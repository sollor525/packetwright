import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { unpack } from "../src/lib/library/archive";
import { addProjectExamples } from "../src/lib/library/project-examples";
import { checkPublishedLinks } from "../src/lib/library/link-check";
import { compareEditions, reviewPage } from "../src/lib/library/review";
import { writePage } from "../src/lib/library/pages";
import { fmtDate, toDateInput } from "../src/lib/utils";

let db: PrismaClient;
let dir: string;
const origin = "https://site.test";

before(async () => {
    dir = await mkdtemp(join(tmpdir(), "packetwright-publishing-tools-"));
    process.env.DATABASE_URL = "file:" + join(dir, "live.db");
    process.env.BACKUP_DIR = join(dir, "local");
    delete process.env.BACKUP_MIRROR_DIR;
    delete process.env.BACKUP_DRILL_HOURS;
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
        stdio: "pipe",
    });
    db = (await import("../src/lib/db")).prisma;
});
beforeEach(async () => {
    // 每个用例独立准备资料，以免一项故意制造的缺图进入另一项演练。
    await db.revision.deleteMany();
    await db.product.deleteMany();
    await db.post.deleteMany();
    await db.media.deleteMany();
    await db.backupPolicy.deleteMany();
    delete process.env.BACKUP_MIRROR_DIR;
    delete process.env.BACKUP_DRILL_HOURS;
});
after(async () => {
    await db?.$disconnect();
    if (dir) await rm(dir, { force: true, recursive: true });
});

test("六个项目各有可核对的真实配图，重复补入保留原稿及回收项", async () => {
    const created = await db.$transaction(addProjectExamples);
    assert.equal(created.length, 6);
    const projects = await db.product.findMany({ include: { shots: true } });
    assert(
        projects.every(
            (p) =>
                !p.published &&
                p.shots.length === 1 &&
                p.shots[0].caption &&
                p.shots[0].imageUrl.startsWith("/media/"),
        ),
    );
    await db.product.update({
        where: { slug: "nsm" },
        data: { name: "作者改过的名称", deletedAt: new Date() },
    });
    assert.deepEqual(await db.$transaction(addProjectExamples), []);
    assert.equal((await db.product.findUniqueOrThrow({ where: { slug: "nsm" } })).name, "作者改过的名称");
});

test("重复打开文章仍是作者选择的日期，末尾追加段落只列出新增内容", () => {
    const zone = process.env.TZ;
    try {
        process.env.TZ = "America/New_York";
        const date = new Date("2026-12-13");
        assert.equal(toDateInput(date), "2026-12-13");
        assert.equal(fmtDate(date), "2026.12.13");
        assert.deepEqual(compareEditions({ publishedAt: date }, { publishedAt: toDateInput(date) }), []);
        const [body] = compareEditions({ content: "原文" }, { content: "原文\n\n新段" });
        assert(body.changes.every((c) => c.added && !c.text.includes("原文")));
    } finally {
        if (zone === undefined) delete process.env.TZ;
        else process.env.TZ = zone;
    }
});

test("发布对照使用工作稿并显示段落、截图及地址变化，历史版本只能在所属页面查看", async () => {
    const row = await db.$transaction((tx) =>
        writePage(tx, "post", null, { slug: "diff", title: "原题", content: "开头\n\n旧段\n\n结尾" }, true),
    );
    await db.$transaction((tx) =>
        writePage(
            tx,
            "post",
            row.id,
            { title: "改题", content: "开头\n\n新段\n\n结尾" },
            false,
            row.editVersion,
        ),
    );
    const diff = await db.$transaction((tx) => reviewPage(tx, "post", row.id));
    assert.deepEqual(
        diff?.changes.map((c) => c.key),
        ["title", "content"],
    );
    assert(!JSON.stringify(diff?.changes).includes("开头"));
    assert.equal((await db.post.findUniqueOrThrow({ where: { id: row.id } })).title, "原题");
    await db.$transaction((tx) => writePage(tx, "post", row.id, {}, true, diff?.version));
    const rev = await db.revision.findFirstOrThrow({ where: { pageId: row.id } });
    const h = await db.$transaction((tx) => reviewPage(tx, "post", row.id, rev.id));
    assert(h?.changes[0].changes.some((p) => p.added && p.text === "原题"));
    assert.equal(await db.$transaction((tx) => reviewPage(tx, "product", "absent", rev.id)), null);
    const fields = compareEditions(
        { gallery: [], links: "{}" },
        { gallery: [{ title: "一张图", imageUrl: "/media/a" }], links: '{"a":"/blog/b"}' },
    );
    assert.deepEqual(
        fields.map((f) => f.key),
        ["gallery", "links"],
    );
    const one = { title: "第一张", imageUrl: "/media/a", sort: 1 },
        two = { title: "第二张", imageUrl: "/media/b", sort: 2 };
    assert.equal(
        compareEditions({ gallery: [one, two] }, { gallery: [{ ...one, sort: 3 }, two] })[0].key,
        "gallery",
    );
});

test("检查只看公开版，能定位失效章节、撤回页和缺图，修订发布后立即恢复", async () => {
    await db.$transaction(addProjectExamples);
    const target = await db.$transaction((tx) =>
        writePage(tx, "post", null, { slug: "target", title: "目标", content: "## 章节" }, true),
    );
    const png = (await db.media.findFirstOrThrow()).id;
    const privateImage = (await db.media.findFirstOrThrow({ where: { id: { not: png } } })).id;
    const body =
        "[章节](target#章节) [坏章节](target#改名) ![图](/media/" +
        png +
        ") [未公开原图](/media/" +
        privateImage +
        ") ![缺图](/shots/missing.png) [外站](https://outside.test/not-scanned)";
    const ref = await db.$transaction((tx) =>
        writePage(tx, "post", null, { slug: "links", title: "来源", content: body }, true),
    );
    await db.$transaction((tx) =>
        writePage(tx, "post", ref.id, { content: "[草稿链接](/private)" }, false, ref.editVersion),
    );
    const check = () => db.$transaction((tx) => checkPublishedLinks(tx, origin));
    const result = await check();
    assert.deepEqual(result.findings.map((f) => f.reason).sort(), [
        "图片已无公开引用",
        "图片缺失",
        "章节已改名或不存在",
    ]);
    assert(result.findings.every((f) => f.editor.endsWith(ref.id)));
    await db.post.update({ where: { id: target.id }, data: { published: false } });
    assert(
        (await check()).findings.some(
            (f) => f.reason.includes("未公开") && decodeURI(f.target) === "target#章节",
        ),
    );
    await db.$transaction((tx) =>
        writePage(tx, "post", ref.id, { content: "[关于作者](/about#contact)" }, true),
    );
    assert.deepEqual((await check()).findings, []);
});

test("旧手册可单独导出，迁移需要确认，保留待审稿、历史、同名文章和图片", async () => {
    const { createBackup, inspectUpload, downloadManuals, restoreBackup } =
        await import("../src/lib/library/backup");
    await db.$transaction(addProjectExamples);
    const owner = await db.product.findUniqueOrThrow({ where: { slug: "nta-probe" } });
    const media = await db.media.findFirstOrThrow();
    await db.post.create({ data: { slug: "nta-probe-guide", title: "同名旧文章" } });
    const backup = join(process.env.BACKUP_DIR!, await createBackup("manual"));
    const old = new PrismaClient({ datasourceUrl: "file:" + backup });
    try {
        // 使用上一版 Doc 的输入字段和真实 SQLite 文件走完整上传入口。
        await old.$executeRawUnsafe(
            "CREATE TABLE Doc (id TEXT PRIMARY KEY,productId TEXT NOT NULL REFERENCES Product(id),slug TEXT,title TEXT,kind TEXT,content TEXT,contentFormat TEXT,sourceFile TEXT,links TEXT,draft TEXT,deletedAt DATETIME,published BOOLEAN,sort INTEGER)",
        );
        await old.$executeRawUnsafe(
            "INSERT INTO Doc VALUES (?,?,?,?,?,?,?,?,?,?,NULL,1,0)",
            "original-doc",
            owner.id,
            "guide",
            "旧手册",
            "使用手册",
            "![图](/media/" + media.id + ")",
            "markdown",
            "guide.md",
            "{}",
            JSON.stringify({ title: "手册工作稿", content: "[返回项目](/products/nta-probe)" }),
        );
        await old.revision.create({
            data: {
                kind: "doc",
                pageId: "original-doc",
                snapshot: JSON.stringify({ title: "历史标题", content: "旧正文" }),
            },
        });
        await old.post.create({
            data: {
                slug: "referrer",
                title: "链接来源",
                content: "[引用](/products/nta-probe/docs/guide#章节)",
            },
        });
    } finally {
        await old.$disconnect();
    }
    const inspection = await inspectUpload(new Blob([new Uint8Array(await readFile(backup))]).stream());
    assert.equal(inspection.manuals[0].title, "旧手册");
    assert.equal(inspection.manuals[0].project, owner.name);
    const zip = await unpack(Buffer.from(await downloadManuals(inspection.token, origin)), "manuals.zip");
    assert.equal(zip.files.get("manuals/1/original.md")?.toString(), "![图](/media/" + media.id + ")");
    assert(
        zip.files.has("manuals/1/draft.md") &&
            zip.files.has("manuals/1/revision-1.md") &&
            zip.files.has("media/" + media.id),
    );
    await assert.rejects(restoreBackup(inspection.token), /确认转为文章草稿/);
    assert.equal(await db.post.count({ where: { title: "手册工作稿" } }), 0);
    const confirmations = await Promise.allSettled([
        restoreBackup(inspection.token, true, origin),
        restoreBackup(inspection.token, true, origin),
    ]);
    assert.equal(confirmations.filter((result) => result.status === "fulfilled").length, 1);
    assert(
        confirmations.some(
            (result) => result.status === "rejected" && /重新检查备份/.test(result.reason.message),
        ),
    );
    const draft = await db.post.findUniqueOrThrow({ where: { slug: "nta-probe-guide-2" } });
    assert(!draft.published);
    assert.equal(draft.title, "手册工作稿");
    assert.match(draft.links, /\/projects\/nta-probe/);
    assert.equal(await db.revision.count({ where: { kind: "post", pageId: draft.id } }), 2);
    assert.equal(await db.revision.count({ where: { kind: "doc" } }), 0);
    const ref = await db.post.findUniqueOrThrow({ where: { slug: "referrer" } });
    assert.match(ref.links, /\/blog\/nta-probe-guide-2#(?:章节|%E7%AB%A0)/);
});

test("从另一目录副本恢复到空库，抽查内容、图片并记录日期，失败不覆盖上次成功", async () => {
    const { createBackup, mirrorBackup, rehearseBackup, lastDrill } =
        await import("../src/lib/library/backup");
    await db.$transaction(addProjectExamples);
    await db.post.create({ data: { slug: "drill", title: "演练文章", content: "## 正文" } });
    const remote = join(dir, "mirror");
    await mkdir(remote);
    process.env.BACKUP_MIRROR_DIR = remote;
    const name = await createBackup("manual");
    await mirrorBackup(name);
    assert.deepEqual(await readFile(join(remote, name)), await readFile(join(process.env.BACKUP_DIR!, name)));
    await db.post.create({ data: { title: "只在运行站点", slug: "live-after-snapshot" } });
    const result = await rehearseBackup("", "mirror", origin);
    assert(result.project && result.article && result.image);
    assert.equal(result.file, name);
    assert.equal(result.location, "mirror");
    assert(await db.post.findUnique({ where: { slug: "live-after-snapshot" } }));
    const copy = new PrismaClient({ datasourceUrl: "file:" + join(remote, name) });
    try {
        const im = await copy.media.findFirstOrThrow({ orderBy: { id: "asc" } });
        await copy.media.update({ where: { id: im.id }, data: { bytes: Buffer.from("损坏") } });
    } finally {
        await copy.$disconnect();
    }
    await assert.rejects(rehearseBackup(name, "mirror", origin), /摘要不符/);
    assert.deepEqual(await lastDrill(), result);
    process.env.BACKUP_MIRROR_DIR = join(dir, "missing-mount");
    await assert.rejects(mirrorBackup(name), /本机副本已生成/);
    assert(await readFile(join(process.env.BACKUP_DIR!, name)));
});

test("定时备份按计划演练，异机仅清理超额定时文件并保留手动副本", async () => {
    const { createBackup, mirrorBackup, runScheduled, lastDrill } = await import("../src/lib/library/backup");
    const remote = await mkdtemp(join(dir, "scheduled-mirror-"));
    process.env.BACKUP_MIRROR_DIR = remote;
    process.env.BACKUP_DRILL_HOURS = "48";
    await db.$transaction(addProjectExamples);
    await db.post.create({ data: { slug: "automatic", title: "定时演练文章" } });
    const manual = await createBackup("manual");
    await mirrorBackup(manual);
    await db.backupPolicy.create({ data: { id: 1, enabled: true, keep: 1, hours: 1 } });
    // 第一个时点超过上次演练两天；第二个时点仍在同一次演练周期内。
    await runScheduled(new Date(Date.now() + 72 * 3600000));
    const evidence = await lastDrill();
    assert(evidence?.file.startsWith("scheduled-") && evidence.location === "mirror");
    await runScheduled(new Date(Date.now() + 2 * 3600000));
    assert.deepEqual(await lastDrill(), evidence);
    const files = await readdir(remote);
    assert(files.includes(manual));
    assert.equal(files.filter((f) => f.startsWith("scheduled-")).length, 1);
});

test("已缓存图片在最后一处公开引用撤回后重新核对，多页共用与重新发布均可读", async () => {
    const { serveImage } = await import("../src/lib/library/public-images");
    await db.$transaction(addProjectExamples);
    const first = await db.product.findUniqueOrThrow({
        where: { slug: "vpp-ips" },
        include: { shots: true },
    });
    const url = first.shots[0].imageUrl,
        id = url.slice(7);
    const visitor = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    try {
        const get = (tag = false, authed = false) =>
            visitor.$transaction((tx) =>
                serveImage(
                    tx,
                    id,
                    new Request(origin + url, { headers: tag ? { "If-None-Match": '"' + id + '"' } : {} }),
                    authed,
                ),
            );
        assert.equal((await get()).status, 404);
        assert.equal((await get(false, true)).headers.get("cache-control"), "private, no-store");
        await db.$transaction((tx) => writePage(tx, "product", first.id, {}, true));
        const fresh = await get();
        assert.equal(fresh.status, 200);
        assert.equal(fresh.headers.get("cache-control"), "private, no-cache");
        assert.equal((await get(true)).status, 304);
        const second = await db.$transaction((tx) =>
            writePage(
                tx,
                "post",
                null,
                { slug: "also", title: "共用图片", content: "![图](" + url + ")" },
                true,
            ),
        );
        await db.product.update({ where: { id: first.id }, data: { published: false } });
        assert.equal((await get(true)).status, 304);
        await db.post.update({ where: { id: second.id }, data: { published: false } });
        const withdrawn = await get(true);
        assert.equal(withdrawn.status, 404);
        assert.match(withdrawn.headers.get("cache-control")!, /no-store/);
        await db.$transaction((tx) => writePage(tx, "post", second.id, {}, true));
        assert.equal((await get()).status, 200);
    } finally {
        await visitor.$disconnect();
    }
});
