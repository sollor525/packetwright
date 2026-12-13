import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
    copyFile,
    mkdir,
    mkdtemp,
    open,
    readFile,
    readdir,
    realpath,
    rename,
    rm,
    stat,
    writeFile,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { archiveManuals, migrateManuals, readManuals } from "./legacy-manuals";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { PrismaClient } from "@prisma/client";
import { prisma } from "../db";
import { catalog } from "./catalog";
import { documentReferences, managedImage, missingImage, refKey, renderDocument } from "./document";
import { localImage } from "./assets";
import { pageLinks, type Transaction } from "./pages";

const tables = ["Product", "Post", "Screenshot", "Revision", "Media", "BackupPolicy"] as const;
const marker = 0x50575431;
const filename = /^(manual|scheduled|before-restore)-[\dTZ-]+-[\da-f-]{36}\.db$/;

/** 备份跟随 SQLite 数据目录，可通过环境变量指定独立磁盘。 */
export function backupDir() {
    const source = (process.env.DATABASE_URL || "file:./dev.db").replace(/^file:/, "").split("?")[0];
    return resolve(process.env.BACKUP_DIR || join(dirname(resolve("prisma", source)), "backups"));
}

/** 只列出完整、已原子发布的备份，正在写入的临时文件不会出现在后台。 */
export async function listBackups() {
    const dir = backupDir();
    await mkdir(dir, { recursive: true, mode: 0o700 });
    return backupFiles(dir);
}

/** 从指定目录取出完整快照，按文件中的 UTC 时间由新到旧排列。 */
async function backupFiles(dir: string) {
    return (await readdir(dir))
        .filter((name) => filename.test(name))
        .sort((a, b) => b.slice(b.indexOf("20")).localeCompare(a.slice(a.indexOf("20"))));
}

/** 对独立数据库只使用一个连接，保证连接级的 SQLite 设置和附加库不会串到网站请求。 */
function clientAt(url: string) {
    return new PrismaClient({ datasourceUrl: url + (url.includes("?") ? "&" : "?") + "connection_limit=1" });
}

/** 在备份副本中接管旧文章、修订及截图手工放入 public 的图片，保持原数据库不变。 */
async function includeLegacyImages(db: PrismaClient) {
    await db.$transaction(
        async (tx) => {
            const all = await catalog(tx, undefined, true);
            /** 读取仍在 public 目录或嵌在原稿里的图片，把副本加入备份数据库。 */
            async function collect(body: string, format: string, serialized: string, url: string) {
                const links = pageLinks(serialized);
                const sources = new Set<string>();
                renderDocument(body, format, (raw, image) => {
                    if (image) sources.add(raw);
                    return raw;
                });
                for (const raw of sources) {
                    const key = refKey(raw);
                    const target = links[key] ?? raw;
                    if (target.startsWith("/media/") || /^(?:https?:)?\/\//i.test(target)) continue;
                    const image = await localImage(tx, target, url);
                    if (!image) continue;
                    await tx.media.upsert({ where: { id: image.id }, create: image, update: {} });
                    links[key] = "/media/" + image.id;
                }
                return JSON.stringify(links);
            }
            /** 修订里可能仍引用已经从当前图册撤下的旧站文件。 */
            async function collectGallery(items: { imageUrl: string }[] | undefined, url: string) {
                for (const shot of items || []) {
                    if (shot.imageUrl.startsWith("/media/")) continue;
                    const image = await localImage(tx, shot.imageUrl, url);
                    if (image) {
                        await tx.media.upsert({ where: { id: image.id }, create: image, update: {} });
                        shot.imageUrl = "/media/" + image.id;
                    }
                }
            }
            for (const item of all) {
                const row = item.row;
                const links = await collect(
                    "description" in row ? row.description : row.content,
                    row.contentFormat,
                    row.links,
                    item.url,
                );
                let draft = row.draft;
                if (draft) {
                    const d = JSON.parse(draft);
                    d.links = await collect(
                        d.description ?? d.content ?? "",
                        d.contentFormat,
                        d.links || "{}",
                        item.url,
                    );
                    await collectGallery(d.gallery, item.url);
                    draft = JSON.stringify(d);
                }
                if (links === row.links && draft === row.draft) continue;
                const change = { where: { id: row.id }, data: { links, draft } };
                if (item.kind === "product") await tx.product.update(change);
                else await tx.post.update(change);
            }
            for (const rev of await tx.revision.findMany()) {
                const owner = all.find((p) => p.kind === rev.kind && p.row.id === rev.pageId);
                if (!owner) continue;
                const data = JSON.parse(rev.snapshot);
                const links = await collect(
                    data.description ?? data.content ?? "",
                    data.contentFormat || "markdown",
                    data.links || "{}",
                    owner.url,
                );
                await collectGallery(data.gallery, owner.url);
                const snapshot = JSON.stringify({ ...data, links });
                if (snapshot !== rev.snapshot)
                    await tx.revision.update({ where: { id: rev.id }, data: { snapshot } });
            }
            for (const shot of await tx.screenshot.findMany()) {
                if (shot.imageUrl.startsWith("/media/")) continue;
                const owner = all.find((p) => p.kind === "product" && p.row.id === shot.productId);
                const image = await localImage(tx, shot.imageUrl, owner?.url || "/");
                if (!image) continue;
                await tx.media.upsert({ where: { id: image.id }, create: image, update: {} });
                await tx.screenshot.update({
                    where: { id: shot.id },
                    data: { imageUrl: "/media/" + image.id },
                });
            }
        },
        { timeout: 300000 },
    );
}

/** 用 SQLite 在线快照取得一致的正文、历史和图片；写完后才让备份可下载。 */
export async function createBackup(reason: "manual" | "scheduled" | "before-restore") {
    const dir = backupDir();
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const name = reason + "-" + new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID() + ".db";
    const temp = join(dir, name + ".partial");
    try {
        // SQLite 可以写入已有的空文件，先以私有权限创建，配置到共享磁盘时也能保护内容。
        const handle = await open(temp, "wx", 0o600);
        await handle.close();
        await prisma.$executeRawUnsafe("VACUUM INTO ?", temp);
        const db = clientAt("file:" + temp);
        try {
            await includeLegacyImages(db);
            await db.$executeRawUnsafe("PRAGMA application_id=" + marker);
        } finally {
            await db.$disconnect();
        }
        await rename(temp, join(dir, name));
        return name;
    } finally {
        await rm(temp, { force: true });
    }
}

/** 只允许读取本后台生成的备份文件；按流下载，数据库大小不受请求内存上限影响。 */
export async function downloadBackup(name: string) {
    if (!filename.test(name) || basename(name) !== name) throw new Error("备份文件名无效。");
    const path = join(backupDir(), name);
    const info = await stat(path);
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>, {
        headers: {
            "Content-Type": "application/octet-stream",
            "Content-Length": String(info.size),
            "Content-Disposition": 'attachment; filename="' + name + '"',
            "Cache-Control": "private, no-store",
        },
    });
}

/** 恢复上传采用随机文件名，未提交的上传在下次检查时清理。 */
function restorePath(token: string) {
    if (!/^[0-9a-f-]{36}$/.test(token)) throw new Error("恢复编号无效，请重新选择备份。");
    return join(backupDir(), "restore-" + token + ".pending");
}

/** 在读取表之前核对备份标识、普通表结构、数据库页和外键的一致性。 */
async function inspect(db: Transaction, prefix: "main" | "incoming") {
    const [mark] = await db.$queryRawUnsafe<{ application_id: bigint }[]>(
        "PRAGMA " + prefix + ".application_id",
    );
    if (Number(mark.application_id) !== marker) throw new Error("请选择由本站后台导出的整站 SQLite 备份。");
    const special = await db.$queryRawUnsafe<unknown[]>(
        "SELECT name FROM " +
            prefix +
            ".sqlite_master WHERE type IN ('view','trigger') OR upper(sql) LIKE 'CREATE VIRTUAL TABLE%'",
    );
    if (special.length) throw new Error("备份含有不支持的数据库对象。");
    const [check] = await db.$queryRawUnsafe<{ quick_check: string }[]>("PRAGMA " + prefix + ".quick_check");
    if (
        check.quick_check !== "ok" ||
        (await db.$queryRawUnsafe<unknown[]>("PRAGMA " + prefix + ".foreign_key_check")).length
    )
        throw new Error("备份数据库完整性检查失败。");
    const counts: Record<string, number> = {};
    for (const table of tables) {
        const actual = await db.$queryRawUnsafe<{ name: string; type: string }[]>(
            "PRAGMA " + prefix + ".table_info(" + table + ")",
        );
        const expected = await prisma.$queryRawUnsafe<{ name: string; type: string }[]>(
            "PRAGMA table_info(" + table + ")",
        );
        // 旧快照没有编辑版本和回收时间。只为这两个明确可升级的字段提供缺省值。
        const optional = ["Product", "Post"].includes(table) ? ["editVersion", "deletedAt"] : [];
        if (
            !expected.length ||
            actual.some((a) => !expected.some((c) => a.name === c.name && a.type === c.type)) ||
            expected.some(
                (c) =>
                    !optional.includes(c.name) && !actual.some((a) => a.name === c.name && a.type === c.type),
            )
        ) {
            throw new Error("备份版本与此站的数据结构不一致：" + table);
        }
        const [count] = await db.$queryRawUnsafe<{ n: bigint }[]>(
            "SELECT count(*) AS n FROM " + prefix + '."' + table + '"',
        );
        counts[table] = Number(count.n);
    }
    return counts;
}

/** 按旧版和新版快照共有的字段检查当前稿、待审稿、图册及历史。缺图允许恢复，确认前列出受影响资料。 */
async function inspectImageReferences(
    db: Transaction,
    manuals: Awaited<ReturnType<typeof readManuals>> = [],
    origin = "https://packetwright.invalid",
) {
    const available = new Set((await db.media.findMany({ select: { id: true } })).map((x) => x.id));
    const warnings = new Set<string>();
    /** 快照内的托管图片必须有对应二进制；仍为本机路径的图片没有随备份保存。 */
    function check(page: string, targets: Iterable<string>, url: string) {
        for (const target of targets) {
            if (!target || /^data:/i.test(target)) continue;
            const base = new URL(url, origin);
            if (URL.canParse(target, base) && new URL(target, base).origin !== base.origin) continue;
            const id = managedImage(target, base.href);
            if (!id || !available.has(id)) warnings.add(missingImage(page, target));
        }
    }
    /** 为原稿和图册使用同一套图片解析，记录可区分的页面名称及版本。 */
    function inspectBody(
        name: string,
        data: {
            description?: string;
            content?: string;
            contentFormat?: string;
            links?: string;
            gallery?: { imageUrl: string }[];
        },
        url: string,
    ) {
        const { images } = documentReferences(
            data.description ?? data.content ?? "",
            data.contentFormat ?? "markdown",
            pageLinks(data.links ?? "{}"),
        );
        for (const shot of data.gallery || []) images.add(shot.imageUrl);
        check(name, images, url);
    }
    const fields = { id: true, slug: true, draft: true, links: true, contentFormat: true } as const;
    const [products, posts, shots, versions] = await Promise.all([
        db.product.findMany({ select: { ...fields, name: true, description: true } }),
        db.post.findMany({ select: { ...fields, title: true, content: true } }),
        db.screenshot.findMany({
            select: { imageUrl: true, product: { select: { name: true, slug: true } } },
        }),
        db.revision.findMany({ select: { kind: true, pageId: true, snapshot: true } }),
    ]);
    const owner = new Map<string, { name: string; url: string }>();
    const pages = [
        ...products.map((r) => ({ row: r, name: r.name, url: "/projects/" + r.slug, kind: "product" })),
        ...posts.map((r) => ({ row: r, name: r.title, url: "/blog/" + r.slug, kind: "post" })),
    ];
    for (const { row, name, url, kind } of pages) {
        owner.set(kind + ":" + row.id, { name, url });
        inspectBody(name + "（" + url + "）", row, url);
        if (row.draft) inspectBody(name + "（待审稿 " + url + "）", JSON.parse(row.draft), url);
    }
    for (const manual of manuals) {
        const url = "/products/" + manual.owner + "/docs/" + manual.slug;
        owner.set("doc:" + manual.id, { name: manual.title, url });
        inspectBody(manual.title, manual, url);
        if (manual.draft)
            inspectBody(manual.title + "（待审稿）", { ...manual, ...JSON.parse(manual.draft) }, url);
    }
    for (const shot of shots)
        check(shot.product.name + "（图册）", [shot.imageUrl], "/projects/" + shot.product.slug);
    for (const rev of versions) {
        const page = owner.get(rev.kind + ":" + rev.pageId);
        if (page)
            inspectBody(page.name + "（历史版本 " + page.url + "）", JSON.parse(rev.snapshot), page.url);
    }
    return [...warnings].sort();
}

/** 将备份流写入暂存并只读检查；只有管理员再次确认时才替换当前站点。 */
export async function inspectUpload(
    body: ReadableStream<Uint8Array> | null,
    origin = "https://packetwright.invalid",
) {
    if (!body) throw new Error("请选择备份文件。");
    await mkdir(backupDir(), { recursive: true, mode: 0o700 });
    for (const old of await readdir(backupDir())) {
        if (!/^restore-[0-9a-f-]{36}\.pending$/.test(old)) continue;
        const path = join(backupDir(), old);
        const file = await stat(path).catch((error) => {
            // 另一个恢复请求可能刚刚取走暂存文件。
            if (error.code === "ENOENT") return null;
            throw error;
        });
        if (file && file.mtimeMs < Date.now() - 7200000) await rm(path, { force: true });
    }
    const token = randomUUID();
    const path = restorePath(token);
    try {
        await pipeline(
            Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]),
            createWriteStream(path, { flags: "wx", mode: 0o600 }),
        );
        const handle = await open(path, "r");
        try {
            const head = Buffer.alloc(16);
            await handle.read(head, 0, head.length, 0);
            if (head.toString() !== "SQLite format 3\u0000") throw new Error("文件不是 SQLite 整站备份。");
        } finally {
            await handle.close();
        }
        const db = clientAt("file:" + path);
        try {
            await db.$executeRawUnsafe("PRAGMA trusted_schema=OFF");
            const counts = await inspect(db, "main");
            const manuals = await readManuals(db, "main");
            return {
                token,
                counts,
                manuals: manuals.map(({ id, title, project }) => ({ id, title, project })),
                warnings: await inspectImageReferences(db, manuals, origin),
            };
        } finally {
            await db.$disconnect();
        }
    } catch (error) {
        await rm(path, { force: true });
        throw error;
    }
}

/** 按依赖顺序写入附加的快照；真实恢复和空库演练使用相同的列映射与版本更新。 */
async function copySnapshot(tx: Transaction) {
    for (const table of [...tables].reverse()) await tx.$executeRawUnsafe('DELETE FROM main."' + table + '"');
    for (const table of tables) {
        const fields = await tx.$queryRawUnsafe<{ name: string }[]>("PRAGMA main.table_info(" + table + ")");
        const incoming = await tx.$queryRawUnsafe<{ name: string }[]>(
            "PRAGMA incoming.table_info(" + table + ")",
        );
        const cols = fields.map((f) => '"' + f.name + '"').join(",");
        const expressions = fields
            .map((f) =>
                f.name === "editVersion"
                    ? "lower(hex(randomblob(16)))"
                    : incoming.some((i) => i.name === f.name)
                      ? '"' + f.name + '"'
                      : "NULL",
            )
            .join(",");
        await tx.$executeRawUnsafe(
            'INSERT INTO main."' +
                table +
                '" (' +
                cols +
                ") SELECT " +
                expressions +
                ' FROM incoming."' +
                table +
                '"',
        );
    }
}

/** 已检查的上传仅能在两小时内使用，单独导出旧手册不会修改站点。 */
async function availableUpload(token: string) {
    const path = restorePath(token);
    const file = await stat(path).catch((error) => {
        if (error.code === "ENOENT")
            throw new Error("预览已失效或正在恢复，请重新检查备份。", { cause: error });
        throw error;
    });
    if (file.mtimeMs < Date.now() - 7200000) throw new Error("恢复预览已过期，请重新检查备份。");
    return path;
}

/** 导出上传快照中的手册原稿、配图及修订，返回独立 ZIP。 */
export async function downloadManuals(token: string, origin: string) {
    const db = clientAt("file:" + (await availableUpload(token)) + "?mode=ro");
    try {
        await db.$executeRawUnsafe("PRAGMA trusted_schema=OFF");
        await inspect(db, "main");
        return await archiveManuals(db, await readManuals(db, "main"), origin);
    } finally {
        await db.$disconnect();
    }
}

/** 在持有写锁时保存原站，再用同一事务恢复所有业务表；失败时 SQLite 回滚全部替换。 */
export async function restoreBackup(
    token: string,
    convertManuals = false,
    origin = "https://packetwright.invalid",
) {
    const pending = await availableUpload(token);
    const path = pending + ".restoring";
    // 原子取走预览文件，同一确认编号不能重复覆盖站点。恢复失败时可重新确认。
    await rename(pending, path).catch((error) => {
        if (error.code === "ENOENT")
            throw new Error("预览已失效或正在恢复，请重新检查备份。", { cause: error });
        throw error;
    });
    const db = clientAt(process.env.DATABASE_URL || "file:./dev.db");
    let safety = "";
    let restored = false;
    try {
        await db.$executeRawUnsafe("PRAGMA trusted_schema=OFF");
        await db.$executeRawUnsafe("ATTACH DATABASE ? AS incoming", path);
        await inspect(db, "incoming");
        const manuals = await readManuals(db, "incoming");
        if (manuals.length && !convertManuals) throw new Error("请先核对旧手册清单并确认转为文章草稿。");
        await db.$transaction(
            async (tx) => {
                await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
                safety = await createBackup("before-restore");
                await copySnapshot(tx);
                if (manuals.length) await migrateManuals(tx, manuals, origin);
            },
            { timeout: 300000 },
        );
        restored = true;
    } finally {
        try {
            await db.$disconnect();
        } finally {
            if (restored) await rm(path, { force: true });
            else await rename(path, pending);
        }
    }
    return safety;
}

/** 到期时由一个进程取得租约，写入定时副本并按数量清理；失败原因留在后台。 */
export async function runScheduled(now = new Date()) {
    const policy = await prisma.backupPolicy.findUnique({ where: { id: 1 } });
    if (!policy?.enabled || (policy.nextRun && policy.nextRun > now)) return;
    const lease = new Date(now.getTime() + 3600_000);
    const acquired = await prisma.backupPolicy.updateMany({
        where: { id: 1, enabled: true, nextRun: policy.nextRun },
        data: { nextRun: lease },
    });
    if (!acquired.count) return;
    try {
        const name = await createBackup("scheduled");
        const files = (await listBackups()).filter((name) => name.startsWith("scheduled-"));
        for (const name of files.slice(policy.keep)) await rm(join(backupDir(), name), { force: true });
        await mirrorBackup(name, policy.keep);
        if (process.env.BACKUP_DRILL_HOURS) {
            const hours = Number(process.env.BACKUP_DRILL_HOURS);
            if (!Number.isSafeInteger(hours) || hours < 1)
                throw new Error("BACKUP_DRILL_HOURS 应为正整数小时。");
            const last = await lastDrill();
            if (!last || Date.parse(last.completed) + hours * 3600000 <= now.getTime()) {
                await rehearseBackup(
                    name,
                    process.env.BACKUP_MIRROR_DIR ? "mirror" : "local",
                    process.env.SITE_ORIGIN || "https://packetwright.invalid",
                );
            }
        }
        const done = new Date();
        await prisma.backupPolicy.updateMany({
            where: { id: 1, nextRun: lease },
            data: {
                lastSuccess: done,
                lastError: "",
                nextRun: new Date(done.getTime() + policy.hours * 3600000),
            },
        });
    } catch (error) {
        await prisma.backupPolicy.updateMany({
            where: { id: 1, nextRun: lease },
            data: { lastError: String(error).slice(0, 500), nextRun: new Date(Date.now() + 300000) },
        });
        throw error;
    }
}

/** 镜像目录由部署者预先挂载；离线或与本地同目录时直接报告错误。 */
async function mirrorDirectory() {
    const configured = process.env.BACKUP_MIRROR_DIR;
    if (!configured) throw new Error("尚未配置异机备份目录 BACKUP_MIRROR_DIR。");
    const remote = await realpath(configured);
    if (remote === (await realpath(backupDir())) || !(await stat(remote)).isDirectory())
        throw new Error("异机备份需要单独的已挂载目录。");
    return remote;
}

/** 完整写入临时文件后原子更名；失败仍保留本机已生成的副本。 */
export async function mirrorBackup(name: string, keep?: number) {
    if (!process.env.BACKUP_MIRROR_DIR) return;
    if (!filename.test(name)) throw new Error("备份文件名无效。");
    try {
        const dir = await mirrorDirectory();
        const temp = join(dir, name + "." + randomUUID() + ".partial");
        try {
            await copyFile(join(backupDir(), name), temp);
            await rename(temp, join(dir, name));
        } finally {
            await rm(temp, { force: true });
        }
        if (keep) {
            const copies = (await readdir(dir))
                .filter((n) => filename.test(n) && n.startsWith("scheduled-"))
                .sort()
                .reverse();
            for (const old of copies.slice(keep)) await rm(join(dir, old), { force: true });
        }
    } catch (error) {
        throw new Error(
            "本机副本已生成，异机复制失败：" +
                name +
                "。" +
                (error instanceof Error ? error.message : String(error)),
            { cause: error },
        );
    }
}

/** 最近成功演练的证据随运行环境保存，正式整站恢复不会覆盖这份记录。 */
export type DrillResult = {
    /** 完成时间（UTC）。 */ completed: string;
    /** 实际演练的副本名称。 */ file: string;
    /** 本机或配置的异机目录。 */ location: "local" | "mirror";
    /** 实际渲染的项目标题，无项目时为空。 */ project: string;
    /** 实际渲染的文章标题，无文章时为空。 */ article: string;
    /** 已核对实际字节摘要的图片文件名，无图时为空。 */ image: string;
};

/** 读出最近一次成功演练；首次使用时为空，读盘错误向管理员报告。 */
export async function lastDrill(): Promise<DrillResult | null> {
    try {
        return JSON.parse(await readFile(join(backupDir(), "last-drill.json"), "utf8"));
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
    }
}

/** 从指定位置的副本恢复到独立空库，抽读内容及图片，只有全部通过才原子记录成功日期。 */
export async function rehearseBackup(name: string, location: "local" | "mirror", origin: string) {
    const dir = location === "mirror" ? await mirrorDirectory() : backupDir();
    if (!name) name = (await backupFiles(dir))[0] ?? "";
    if (!filename.test(name)) throw new Error("请选择可用的备份。");
    const source = join(dir, name);
    if (!(await stat(source)).isFile()) throw new Error("备份文件不存在。");
    const temp = await mkdtemp(join(tmpdir(), "packetwright-drill-"));
    const trial = clientAt("file:" + join(temp, "empty.db"));
    try {
        // 目标表结构只从运行中站点取得。上传的定义不参与建表。
        const ddl = await prisma.$queryRawUnsafe<{ tbl_name: string; sql: string }[]>(
            "SELECT tbl_name,sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL ORDER BY type DESC",
        );
        for (const row of ddl)
            if (tables.some((t) => t === row.tbl_name)) await trial.$executeRawUnsafe(row.sql);
        await trial.$executeRawUnsafe("PRAGMA trusted_schema=OFF");
        await trial.$executeRawUnsafe("ATTACH DATABASE ? AS incoming", source);
        const counts = await inspect(trial, "incoming");
        const manuals = await readManuals(trial, "incoming");
        await trial.$transaction(
            async (tx) => {
                await copySnapshot(tx);
                if (manuals.length) await migrateManuals(tx, manuals, origin);
            },
            { timeout: 300000 },
        );
        // 转入的手册各占一篇文章，有待审稿的手册另存一条原稿修订。
        const expected: Record<string, number> = {
            ...counts,
            Post: counts.Post + manuals.length,
            Revision: counts.Revision + manuals.filter((doc) => doc.draft).length,
        };
        for (const table of tables) {
            const [row] = await trial.$queryRawUnsafe<{ n: bigint }[]>(
                'SELECT COUNT(*) AS n FROM main."' + table + '"',
            );
            if (Number(row.n) !== expected[table]) throw new Error("演练恢复的记录数量不符：" + table);
        }
        const warnings = await inspectImageReferences(trial, [], origin);
        if (warnings.length) throw new Error("演练发现缺图：" + warnings.slice(0, 3).join("、"));
        const [project, article, image] = await Promise.all([
            trial.product.findFirst({ orderBy: { slug: "asc" } }),
            trial.post.findFirst({ orderBy: { slug: "asc" } }),
            trial.media.findFirst({ orderBy: { id: "asc" } }),
        ]);
        if (project) renderDocument(project.description, project.contentFormat);
        if (article) renderDocument(article.content, article.contentFormat);
        if (image && createHash("sha256").update(image.bytes).digest("hex") !== image.id)
            throw new Error("演练抽查的图片与原始摘要不符。");
        const result: DrillResult = {
            file: name,
            location,
            completed: new Date().toISOString(),
            project: project?.name ?? "",
            article: article?.title ?? "",
            image: image?.name ?? "",
        };
        const record = join(backupDir(), "last-drill.json");
        const pending = record + "." + randomUUID() + ".partial";
        try {
            await writeFile(pending, JSON.stringify(result), { flag: "wx", mode: 0o600 });
            await rename(pending, record);
        } finally {
            await rm(pending, { force: true });
        }
        return result;
    } finally {
        try {
            await trial.$disconnect();
        } finally {
            await rm(temp, { recursive: true, force: true });
        }
    }
}
