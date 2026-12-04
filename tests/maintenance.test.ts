import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { load } from "cheerio";
import { PackageFiles, stripWrapper, unpack } from "../src/lib/library/archive";
import { commitReviewedBundle, optionsSchema, prepareBundle } from "../src/lib/library/bundle";
import { writePage, draftView, routeSlug } from "../src/lib/library/pages";
import { exportBundle } from "../src/lib/library/export";
import { isPublicImage } from "../src/lib/library/public-images";
import { changeTrash } from "../src/lib/library/trash";
import { imageFile } from "../src/lib/library/media";
import { PrismaClient } from "@prisma/client";

let db: PrismaClient;
let root: string;
const origin = "https://library.example";
const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJs8AAAAASUVORK5CYII=",
    "base64",
);

before(async () => {
    root = await mkdtemp(join(tmpdir(), "packetwright-maintenance-"));
    process.env.DATABASE_URL = "file:" + join(root, "site.db");
    process.env.BACKUP_DIR = join(root, "backups");
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
        stdio: "pipe",
    });
    db = (await import("../src/lib/db")).prisma;
});
after(async () => {
    await db?.$disconnect();
    if (root) await rm(root, { recursive: true, force: true });
});

/** 模拟上传入口使用的文件字节、目录和路径。 */
function file(path: string, content: string) {
    const files = new PackageFiles();
    files.add(path, Buffer.from(content));
    return files;
}

/** 使用预览返回的确认摘要提交，和后台保存所选草稿走同一路径。 */
async function imported(files: PackageFiles, options: unknown) {
    const p = await prepareBundle(files, db, optionsSchema.parse(options));
    await db.$transaction((tx) => commitReviewedBundle(tx, p, p.plan.digest));
    return p.plan.pages[0];
}

test("不同粘贴稿、分批同名手册各自新建，显式更新保留网址", async () => {
    const first = await imported(file("pasted.md", "# 第一份独立稿"), { pasted: true });
    const second = await imported(file("pasted.md", "# 第二份独立稿"), { pasted: true });
    const repeated = await imported(file("pasted.md", "# 第一份独立稿"), { pasted: true });
    assert.notEqual(first.url, second.url);
    assert.notEqual(first.url, repeated.url);
    assert.doesNotMatch(first.url, /pasted/);
    await db.$transaction((tx) => writePage(tx, "product", null, { name: "安装", slug: "manuals" }, true));
    const a = await imported(stripWrapper(file("资料/安装/README.md", "# 安装"), true), {
        product: "manuals",
    });
    const b = await imported(stripWrapper(file("资料/维护/README.md", "# 维护"), true), {
        product: "manuals",
    });
    assert.equal(a.source, "安装/README.md");
    assert.equal(b.source, "维护/README.md");
    assert.notEqual(a.url, b.url);
    const update = await imported(file("新版.md", "# 已核对"), {
        product: "manuals",
        choices: { "新版.md": { target: a.url } },
    });
    assert.equal(update.url, a.url);
    assert.equal(await db.doc.count({ where: { product: { slug: "manuals" } } }), 2);
    const corrected = await imported(file("pasted.md", "# 再次核对"), {
        pasted: true,
        product: "manuals",
        choices: { "pasted.md": { target: a.url } },
    });
    assert.equal(corrected.source, "新版.md");
    await imported(file("新版.md", "# 独立手册"), { product: "manuals" });
    const ambiguous = await prepareBundle(
        file("入口.md", "[跳转](新版.md)"),
        db,
        optionsSchema.parse({ product: "manuals" }),
    );
    assert([...ambiguous.plan.pages[0].warnings].some((w) => w.includes("同一来源有多篇资料")));
});
test("过期编辑和过期导入被拒绝，关联章节变化需要重新核对", async () => {
    const row = await db.$transaction((tx) =>
        writePage(
            tx,
            "post",
            null,
            { slug: "current", title: "当前稿", content: "## 初始", sourceFile: "目标.md" },
            false,
        ),
    );
    await db.$transaction((tx) =>
        writePage(tx, "post", row.id, { content: "## 新章节" }, false, row.editVersion),
    );
    await assert.rejects(
        db.$transaction((tx) => writePage(tx, "post", row.id, { content: "旧窗" }, true, row.editVersion)),
        /已更新/,
    );
    const files = file("关联.md", "# 入口\n\n[目标](目标.md#新章节)");
    const opts = optionsSchema.parse({});
    const before = await prepareBundle(files, db, opts);
    assert.equal(before.plan.pages[0].warnings.size, 0);
    await db.$transaction((tx) => writePage(tx, "post", row.id, { content: "## 改名" }, false));
    const after = await prepareBundle(files, db, opts);
    assert.equal(after.plan.pages[0].warnings.size, 1);
    await assert.rejects(
        db.$transaction((tx) => commitReviewedBundle(tx, after, before.plan.digest)),
        /重新核对/,
    );
    await assert.rejects(
        db.$transaction((tx) => commitReviewedBundle(tx, before, before.plan.digest)),
        /重新核对/,
    );
    const latest = await db.post.findUniqueOrThrow({ where: { id: row.id } });
    await imported(file("修改.md", "# 导入后的正文"), {
        choices: { "修改.md": { target: "/blog/current" } },
    });
    await assert.rejects(
        db.$transaction((tx) =>
            writePage(tx, "post", row.id, { content: "旧窗口" }, false, latest.editVersion),
        ),
        /已更新/,
    );
});
test("公开与交接导出隔离，离线介绍完整，中文网址、同站完整地址和相对链接都保留章节", async () => {
    assert.equal(routeSlug(encodeURIComponent("安装")), "安装");
    assert.equal(routeSlug("安装"), "安装");
    assert.equal(routeSlug("%FG"), "");
    const publicImage = imageFile(
        "公开.svg",
        Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>',
        ),
    );
    await db.media.create({ data: publicImage });
    const product = await db.$transaction((tx) =>
        writePage(
            tx,
            "product",
            null,
            {
                gallery: [{ title: "对外截图", imageUrl: "/media/" + publicImage.id }],
                slug: "overview",
                name: "公开名称",
                tagline: "能解决什么？",
                version: "产品版本七",
                demoUrl: "/products/overview/docs/安装#步骤",
                summary: "给访客的摘要",
                features: '[{"title":"功能甲","desc":"说明甲"}]',
            },
            true,
        ),
    );
    const doc = await db.$transaction((tx) =>
        writePage(
            tx,
            "doc",
            null,
            { slug: "安装", title: "中文手册", productId: product.id, content: "## 步骤" },
            true,
        ),
    );
    const post = await db.$transaction((tx) =>
        writePage(
            tx,
            "post",
            null,
            {
                slug: "entry",
                title: "入口",
                content:
                    "[中文](/products/overview/docs/安装?lang=zh#步骤)\n\n[相对](entry?x=1#入口)\n\n[完整](" +
                    origin +
                    "/products/overview)",
            },
            true,
        ),
    );
    const draftImg = imageFile("draft.png", png);
    await db.media.upsert({ where: { id: draftImg.id }, update: {}, create: draftImg });
    await db.$transaction((tx) =>
        writePage(
            tx,
            "product",
            product.id,
            {
                name: "内部名称",
                summary: "未审核摘要",
                description: "未审核正文",
                gallery: [{ title: "私有截图", imageUrl: "/media/" + draftImg.id }],
            },
            false,
        ),
    );
    const keys = new Set(["product:" + product.id, "doc:" + doc.id, "post:" + post.id]);
    const published = await unpack(await db.$transaction((tx) => exportBundle(tx, keys, origin)), "read.zip");
    const shared = await unpack(
        await db.$transaction((tx) => exportBundle(tx, keys, origin, "working")),
        "work.zip",
    );
    const live = load(published.files.get("read/product/overview.html")!.toString());
    for (const label of ["给访客的摘要", "能解决什么？", "功能甲", "说明甲", "中文手册", "产品版本七"])
        assert(live.root().text().includes(label));
    assert(
        ![...published.files.values()].some(
            (bytes) => bytes.includes("未审核") || bytes.includes("内部名称"),
        ),
    );
    for (const anchor of ["docs", "features", "shots"]) assert.equal(live("#" + anchor).length, 1);
    assert.equal(
        decodeURI(
            live("a")
                .filter((_, a) => live(a).text() === "在线演示")
                .attr("href")!,
        ),
        "../doc/overview/安装.html#步骤",
    );
    assert(published.files.has("media/" + publicImage.id + ".svg"));
    assert(!published.files.has("media/" + draftImg.id + ".png"));
    assert(!shared.files.has("media/" + publicImage.id + ".svg"));
    assert(shared.files.has("media/" + draftImg.id + ".png"));
    assert(shared.files.get("source/product/overview.md")!.includes("未审核正文"));
    assert(shared.files.get("read/product/overview.html")!.includes("私有截图"));
    assert(
        JSON.parse(shared.files.get("packetwright.json")!.toString()).pages.some(
            (p: { edition: string }) => p.edition === "draft",
        ),
    );
    const h = load(published.files.get("read/post/entry.html")!.toString());
    assert.deepEqual(
        h("a")
            .map((_, e) => decodeURI(h(e).attr("href")!))
            .get(),
        ["../doc/overview/安装.html?lang=zh#步骤", "entry.html?x=1#入口", "../product/overview.html"],
    );
    const hidden = await db.$transaction((tx) =>
        writePage(tx, "product", null, { slug: "hidden", name: "未发布" }, false),
    );
    const hiddenDoc = await db.$transaction((tx) =>
        writePage(tx, "doc", null, { slug: "guide", title: "隐藏手册", productId: hidden.id }, true),
    );
    await assert.rejects(
        db.$transaction((tx) => exportBundle(tx, new Set(["doc:" + hiddenDoc.id]), origin)),
        /未公开/,
    );
    const handover = await unpack(
        await db.$transaction((tx) => exportBundle(tx, new Set(["doc:" + hiddenDoc.id]), origin, "working")),
        "handover.zip",
    );
    assert.equal(
        JSON.parse(handover.files.get("packetwright.json")!.toString()).pages[0].edition,
        "published",
    );
});
test("图片只随实际公开引用开放，缺图在导入、导出和备份恢复预览中指向具体页面", async () => {
    const image = imageFile("shared.png", png);
    const mk = (slug: string) =>
        db.$transaction((tx) =>
            writePage(
                tx,
                "post",
                null,
                {
                    title: slug,
                    slug,
                    content: "![图](old.png)",
                    links: JSON.stringify({ "old.png": "/media/" + image.id }),
                },
                true,
            ),
        );
    const a = await mk("image-a"),
        b = await mk("image-b");
    assert(await isPublicImage(db, image.id, origin));
    await db.$transaction((tx) => writePage(tx, "post", a.id, { content: "撤图" }, true));
    assert(await isPublicImage(db, image.id, origin));
    await db.$transaction((tx) => writePage(tx, "post", b.id, { content: "撤图" }, true));
    assert(!(await isPublicImage(db, image.id, origin)));
    // 旧库可能留下已失效的对照表；升级后即使未再发布也不会据此开放图片。
    await db.post.update({
        where: { id: b.id },
        data: { links: JSON.stringify({ "old.png": "/media/" + image.id }) },
    });
    assert(!(await isPublicImage(db, image.id, origin)));
    const missing = "/media/" + "b".repeat(64);
    const absolute = await prepareBundle(
        file("本站图.md", "# 本站配图\n\n![图](" + origin + missing + ")"),
        db,
        optionsSchema.parse({}),
        undefined,
        origin,
    );
    assert([...absolute.plan.pages[0].warnings].some((w) => w.includes("本站配图") && w.includes(missing)));
    const page = await imported(file("缺图稿.md", "# 待补图手册\n\n![图](" + missing + ")"), {});
    assert([...page.warnings].some((w) => w.includes("待补图手册") && w.includes(missing)));
    const saved = await db.post.findUniqueOrThrow({ where: { slug: page.slug } });
    await assert.rejects(
        db.$transaction((tx) => exportBundle(tx, new Set(["post:" + saved.id]), origin, "working")),
        /待补图手册.*缺少图片/,
    );
    const { createBackup, inspectUpload, restoreBackup } = await import("../src/lib/library/backup");
    const name = await createBackup("manual");
    const check = await inspectUpload(
        new Blob([new Uint8Array(await readFile(join(process.env.BACKUP_DIR!, name)))]).stream(),
    );
    assert(check.warnings.some((w) => w.includes("待补图手册") && w.includes(missing)));
    const prior = saved.editVersion;
    await restoreBackup(check.token);
    assert.notEqual((await db.post.findUniqueOrThrow({ where: { id: saved.id } })).editVersion, prior);
});
test("回收产品保留手册、图册和历史，恢复为草稿后由作者决定是否发布", async () => {
    const p = await db.product.findUniqueOrThrow({ where: { slug: "overview" } });
    await db.$transaction((tx) => changeTrash(tx, "product", p.id, "remove", p.editVersion));
    const removed = await db.product.findUniqueOrThrow({ where: { id: p.id } });
    assert(removed.deletedAt);
    assert.equal(await db.doc.count({ where: { productId: p.id } }), 1);
    await assert.rejects(
        db.$transaction((tx) => writePage(tx, "product", p.id, { name: "已过期" }, true, p.editVersion)),
        /移除/,
    );
    await db.$transaction((tx) => changeTrash(tx, "product", p.id, "restore", removed.editVersion));
    const restored = await db.product.findUniqueOrThrow({ where: { id: p.id } });
    assert.equal(restored.published, false);
    assert.equal(draftView(restored).name, "内部名称");
    assert((await db.revision.count({ where: { pageId: p.id } })) > 0);
    await assert.rejects(
        db.$transaction((tx) => changeTrash(tx, "product", p.id, "purge", restored.editVersion)),
        /变化/,
    );
});

test("上一版整站快照能恢复，网址、公开版和待审稿保留，旧编辑窗口需要重新核对", async () => {
    const row = await db.$transaction((tx) =>
        writePage(
            tx,
            "post",
            null,
            { slug: "older-snapshot", title: "升级前的文章", content: "原公开正文" },
            true,
        ),
    );
    await db.$transaction((tx) => writePage(tx, "post", row.id, { content: "升级前未发布的修订" }, false));
    const { createBackup, inspectUpload, restoreBackup, listBackups } =
        await import("../src/lib/library/backup");
    const filename = join(process.env.BACKUP_DIR!, await createBackup("manual"));
    // 仅在本用例新建的临时快照上退回上一版表结构，校验真实的跨版本读取路径。
    const old = new PrismaClient({ datasourceUrl: "file:" + filename });
    try {
        for (const table of ["Product", "Doc", "Post"]) {
            await old.$executeRawUnsafe('ALTER TABLE "' + table + '" DROP COLUMN editVersion');
            await old.$executeRawUnsafe('ALTER TABLE "' + table + '" DROP COLUMN deletedAt');
        }
    } finally {
        await old.$disconnect();
    }
    const snapshot = await inspectUpload(new Blob([new Uint8Array(await readFile(filename))]).stream());
    const safety = await restoreBackup(snapshot.token);
    const restored = await db.post.findUniqueOrThrow({ where: { slug: "older-snapshot" } });
    assert.equal(restored.content, "原公开正文");
    assert(restored.published);
    assert.equal(restored.deletedAt, null);
    assert.equal(draftView(restored).content, "升级前未发布的修订");
    assert.notEqual(restored.editVersion, row.editVersion);
    assert((await listBackups()).includes(safety));
});
