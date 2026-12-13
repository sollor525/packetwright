import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { IncomingMessage, type RequestOptions } from "node:http";
import https from "node:https";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import tar from "tar-stream";
import { load } from "cheerio";
import { PackageFiles, pack, unpack } from "../src/lib/library/archive";
import { refKey, renderDocument } from "../src/lib/library/document";
import { commitBundle, planBundle, optionsSchema, catalog } from "../src/lib/library/bundle";
import { draftView, editGallery, pageLinks, writePage } from "../src/lib/library/pages";
import { copyRemoteImage, imageFile } from "../src/lib/library/media";
import { exportBundle } from "../src/lib/library/export";

const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJs8AAAAASUVORK5CYII=",
    "base64",
);

/** 创建含两篇同名手册、跨格式章节、嵌入图及相对路径图的资料。 */
function fixture() {
    const files = new PackageFiles();
    files.add(
        "README.md",
        Buffer.from(
            "# 介绍\n\n[安装步骤](manual/README.html#安装步骤) · [另一篇](notes/README.md#附录)\n\n[待补资料](missing.md)\n",
        ),
    );
    files.add(
        "manual/README.html",
        Buffer.from(
            '<link rel="stylesheet" href="../styles/manual.css"><h1>部署</h1><h2 id="安装步骤">安装步骤</h2><img src="../images/small.png"><a href="../README.md">回到介绍</a><p class="配色" style="background-image:url(../images/small.png)">插图</p>',
        ),
    );
    files.add("styles/manual.css", Buffer.from('.配色 { background-image: url("../images/small.png") }'));
    files.add(
        "notes/README.md",
        Buffer.from(
            "# 另一篇\n\n## 附录\n\n![内嵌](data:image/png;base64," +
                png.toString("base64") +
                ")\n\n![外链](https://images.example.org/one.png)",
        ),
    );
    files.add("images/small.png", png);
    return files;
}

/** 在内存生成标准 TAR，检验和 ZIP 相同的目录及数据读取结果。 */
async function makeTar(files: PackageFiles) {
    const writer = tar.pack();
    for (const [name, data] of files.files) writer.entry({ name, size: data.length }, data);
    writer.finalize();
    const chunks: Buffer[] = [];
    for await (const chunk of writer) {
        assert(chunk instanceof Uint8Array);
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

test("ZIP、TAR、TAR.GZ 保留原目录与同名文档", async () => {
    const files = fixture();
    const bytes = await makeTar(files);
    for (const [name, data] of [
        ["packet.zip", pack(files)],
        ["packet.tar", bytes],
        ["packet.tar.gz", gzipSync(bytes)],
    ] as const) {
        assert.deepEqual((await unpack(data, name)).files, files.files);
    }
    assert.throws(() => files.add("../outside", png));
});

test("外链图片可复制，跳转到内网的请求会在发起连接前被拒绝", async (t) => {
    const requests: string[] = [];
    // 仅替换传输层，使用数字形式地址验证真实的地址分类和逐跳检查，无需访问外网。
    t.mock.method(
        https,
        "get",
        (url: URL, options: RequestOptions, reply: (res: IncomingMessage) => void) => {
            assert.equal(options.agent, false);
            assert.equal(typeof options.lookup, "function");
            requests.push(url.pathname);
            const response = new IncomingMessage(new Socket());
            response.statusCode = url.pathname === "/one.png" ? 200 : 302;
            if (response.statusCode === 200) response.push(png);
            else
                response.headers.location =
                    url.pathname === "/start" ? "/one.png" : "https://127.0.0.1/internal.png";
            response.push(null);
            reply(response);
            return new EventEmitter();
        },
    );
    const host = "https://93.184.216.34";
    const copied = await copyRemoteImage(host + "/start");
    assert.deepEqual(copied.bytes, png);
    assert.equal(copied.mime, "image/png");
    await assert.rejects(copyRemoteImage(host + "/redirect"), /公网/);
    assert.deepEqual(requests, ["/start", "/one.png", "/redirect"]);
});

test("项目草稿、链接、离线资料、定时备份及恢复在隔离库中往返", async () => {
    const root = await mkdtemp(join(tmpdir(), "packetwright-library-"));
    process.env.DATABASE_URL = "file:" + join(root, "site.db");
    process.env.BACKUP_DIR = join(root, "backups");
    const { prisma } = await import("../src/lib/db");
    const { createBackup, inspectUpload, restoreBackup, runScheduled, listBackups } =
        await import("../src/lib/library/backup");
    try {
        execFileSync(
            process.execPath,
            ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"],
            { stdio: "pipe" },
        );
        const seed = () =>
            execFileSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], { stdio: "pipe" });
        seed();
        assert.equal(await prisma.product.count({ where: { published: false } }), 6);
        const sampleImages = await prisma.media.count();
        const p = await prisma.product.create({ data: { name: "归档用例", slug: "example-project", published: false } });
        await prisma.$transaction((tx) => writePage(tx, "product", p.id, { description: "原公开版" }, true));
        const files = fixture();
        const url = "https://images.example.org/one.png";
        const opts = optionsSchema.parse({
            product: "example-project",
            choices: { "README.md": { role: "product" } },
            mirrors: [url],
        });
        const plan = planBundle(
            files,
            await catalog(prisma),
            opts,
            new Map([[url, imageFile("copy.png", png)]]),
        );
        const intro = plan.pages[0];
        const installLink = "manual/README.html#" + encodeURIComponent("安装步骤");
        assert.equal(intro.warnings.size, 1);
        assert.equal(decodeURI(intro.refs[installLink]), "/blog/manual-readme#安装步骤");
        const manual = plan.pages[1];
        assert.equal(manual.refs["../README.md"], "/projects/example-project");
        assert.match(manual.refs["../images/small.png"], /^\/media\/[a-f0-9]{64}$/);
        assert(manual.html.split(manual.refs["../images/small.png"]).length >= 4);
        assert.equal(
            plan.pages[2].refs[refKey("data:image/png;base64," + png.toString("base64"))],
            manual.refs["../images/small.png"],
        );
        assert.equal(plan.pages[2].refs[url], manual.refs["../images/small.png"]);
        await prisma.$transaction((tx) => commitBundle(tx, plan));
        let updated = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
        assert.equal(updated.description, "原公开版");
        assert.notEqual(draftView(updated).description, updated.description);
        await prisma.$transaction((tx) => writePage(tx, "product", p.id, {}, true));
        const earlier = await prisma.revision.findFirstOrThrow({ where: { pageId: p.id } });
        assert.equal(JSON.parse(earlier.snapshot).description, "原公开版");
        await prisma.$transaction((tx) =>
            writePage(tx, "product", p.id, JSON.parse(earlier.snapshot), false),
        );
        updated = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
        assert.equal(draftView(updated).description, "原公开版");
        // 恢复当前介绍作为导出样本，历史记录仍保留。
        await prisma.product.update({ where: { id: p.id }, data: { draft: null } });
        const wanted = new Set(["/projects/example-project", "/blog/manual-readme", "/blog/notes-readme"]);
        const selection = (await catalog(prisma)).filter((c) => wanted.has(c.url));
        const zip = await prisma.$transaction((tx) =>
            exportBundle(
                tx,
                new Set(selection.map((q) => q.kind + ":" + q.row.id)),
                "https://site.example.org",
                "working",
            ),
        );
        const portable = await unpack(zip, "output.zip");
        assert.match(portable.files.get("index.html")!.toString(), /read\/product\/example-project.html/);
        const offline = load(portable.files.get("read/product/example-project.html")!.toString());
        assert.equal(decodeURI(offline("a").first().attr("href")!), "../post/manual-readme.html#安装步骤");
        const offlineManual = load(portable.files.get("read/post/manual-readme.html")!.toString());
        assert.match(offlineManual("style").text(), /\.\.\/\.\.\/media\/[^"]+\.png/);
        assert.match(offlineManual(".配色").attr("style")!, /\.\.\/\.\.\/media\//);
        const copy = planBundle(portable, [], optionsSchema.parse({}));
        assert.equal(copy.pages.length, 3);
        assert.equal(
            copy.pages.find((q) => q.kind === "product")!.refs[installLink],
            intro.refs[installLink],
        );
        assert.equal(copy.media.size, 1);
        const existing = planBundle(portable, await catalog(prisma), optionsSchema.parse({}));
        assert(existing.pages.every((q) => q.existing));
        const data = await prisma.post.findFirstOrThrow({ where: { slug: "manual-readme" } });
        const rendered = renderDocument(
            data.content,
            data.contentFormat,
            (raw) => pageLinks(data.links)[refKey(raw)] ?? raw,
        );
        assert(rendered.anchors.has("安装步骤"));
        await seed();
        assert.equal(await prisma.post.count(), 3);
        const name = await createBackup("manual");
        const bytes = await readFile(join(process.env.BACKUP_DIR!, name));
        const inspection = await inspectUpload(new Blob([new Uint8Array(bytes)]).stream());
        assert.equal(inspection.counts.Media, sampleImages + 1);
        await prisma.post.deleteMany();
        const safety = await restoreBackup(inspection.token);
        assert.match(safety, /^before-restore-/);
        assert.equal(await prisma.post.count(), 3);
        assert.equal(await prisma.media.count(), sampleImages + 1);
        assert.equal(await prisma.revision.count(), 1);
        await prisma.backupPolicy.create({ data: { id: 1, enabled: true, hours: 1, keep: 1 } });
        await Promise.all([runScheduled(), runScheduled()]);
        assert((await prisma.backupPolicy.findUniqueOrThrow({ where: { id: 1 } })).lastSuccess);
        assert.equal((await listBackups()).filter((n) => n.startsWith("scheduled-")).length, 1);
        await runScheduled(new Date(Date.now() + 7200000));
        assert.equal((await listBackups()).filter((n) => n.startsWith("scheduled-")).length, 1);
        // 对已发布产品添加截图时先留在草稿，公开图册随发布和版本恢复一起切换。
        const shot = { title: "导入图", imageUrl: manual.refs["../images/small.png"], sort: 0 };
        await prisma.$transaction((tx) => writePage(tx, "product", p.id, { gallery: [shot] }, false));
        const pending = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
        assert.equal(await prisma.screenshot.count({ where: { productId: p.id } }), 0);
        assert.equal(editGallery(pending, [])[0].title, shot.title);
        const withGallery = await prisma.$transaction((tx) =>
            exportBundle(tx, new Set(["product:" + p.id]), "https://site.example.org", "working"),
        );
        const copyWithGallery = planBundle(
            await unpack(withGallery, "with-gallery.zip"),
            [],
            optionsSchema.parse({}),
        );
        assert.equal(copyWithGallery.pages[0].item?.shots.length, 1);
        assert.equal(copyWithGallery.media.size, 1);
        await prisma.$transaction((tx) => writePage(tx, "product", p.id, {}, true));
        assert.equal(await prisma.screenshot.count({ where: { productId: p.id } }), 1);
        await prisma.$transaction((tx) =>
            writePage(tx, "product", p.id, JSON.parse(earlier.snapshot), false),
        );
        assert.equal(await prisma.screenshot.count({ where: { productId: p.id } }), 1);
        await prisma.$transaction((tx) => writePage(tx, "product", p.id, {}, true));
        assert.equal(await prisma.screenshot.count({ where: { productId: p.id } }), 0);
        await assert.rejects(inspectUpload(new Blob(["无效的整站备份"]).stream()), /SQLite/);
        assert.equal(await prisma.post.count(), 3);
    } finally {
        await prisma.$disconnect();
        await rm(root, { recursive: true, force: true });
    }
});
