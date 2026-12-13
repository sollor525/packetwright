import { z } from "zod";
import type { Revision } from "@prisma/client";
import { PackageFiles, pack } from "./archive";
import { documentReferences, managedImage, refKey, renderDocument } from "./document";
import { pageLinks, writePage, type Transaction } from "./pages";

/** 旧手册的原稿、待审稿及所属项目。旧库可能没有回收时间。 */
const manualFields = z.object({
    /** 手册编号，用来找回旧修订。 */ id: z.string(),
    /** 原所属项目的数据库编号。 */ productId: z.string(),
    /** 在原项目内的展示顺序。 */ sort: z.coerce.number().int(),
    /** 旧站发布状态，仅供归档。 */ published: z.coerce.boolean(),
    /** 原标题。 */ title: z.string(),
    /** 手册原网址的最后一段。 */ slug: z.string(),
    /** 所属项目原网址的最后一段。 */ owner: z.string(),
    /** 预检清单展示的项目名称。 */ project: z.string(),
    /** 原手册分类，转存为文章标签。 */ kind: z.string(),
    /** 原稿全文。 */ content: z.string(),
    /** 原稿使用的文档格式。 */ contentFormat: z.enum(["markdown", "html"]),
    /** 导入时记录的相对文件名。 */ sourceFile: z.string(),
    /** 图片与页面地址的 JSON 对照表。 */ links: z.string(),
    /** 待审稿的 JSON 快照，空值表示没有单独的工作稿。 */ draft: z.string().nullable(),
    /** 本手册移入回收站的时间。 */ deletedAt: z.coerce.date().nullish(),
    /** 所属项目移入回收站的时间。 */ parentRemoved: z.coerce.date().nullish(),
});
type Manual = z.infer<typeof manualFields>;

/** 按内容类型和页面编号汇集修订，大批量导出和迁移时每条修订只归类一次。 */
function indexHistory(rows: Revision[]) {
    const groups = new Map<string, Revision[]>();
    for (const row of rows) {
        const key = row.kind + ":" + row.pageId;
        const group = groups.get(key);
        if (group) group.push(row);
        else groups.set(key, [row]);
    }
    return groups;
}

/** 用旧版本的实际表读取手册；恢复预检、单独导出和迁移使用同一份清单。 */
export async function readManuals(tx: Transaction, schema: "main" | "incoming") {
    const found = await tx.$queryRawUnsafe<unknown[]>(
        "SELECT name FROM " + schema + ".sqlite_master WHERE type='table' AND name='Doc'",
    );
    if (!found.length) return [];
    const fields = await tx.$queryRawUnsafe<{ name: string }[]>("PRAGMA " + schema + ".table_info(Product)");
    const removed = fields.some((f) => f.name === "deletedAt") ? "p.deletedAt" : "NULL";
    const records = await tx.$queryRawUnsafe(
        "SELECT d.*,p.slug AS owner,p.name AS project," +
            removed +
            " AS parentRemoved FROM " +
            schema +
            ".Doc d JOIN " +
            schema +
            ".Product p ON d.productId=p.id ORDER BY p.slug,d.sort,d.slug",
    );
    return z.array(manualFields).parse(records);
}

/** 单独打包原始 Markdown/HTML、待审稿、历史及实际用到的托管图片。原稿中的文字与地址保持原样。 */
export async function archiveManuals(tx: Transaction, manuals: Manual[], origin: string) {
    if (!manuals.length) throw new Error("这份备份没有旧手册。");
    const files = new PackageFiles();
    const media = new Set<string>();
    const missing: string[] = [];
    const revisions = indexHistory(
        await tx.revision.findMany({ where: { kind: "doc" }, orderBy: { createdAt: "asc" } }),
    );
    for (const [i, doc] of manuals.entries()) {
        const folder = "manuals/" + (i + 1);
        const base = new URL("/products/" + doc.owner + "/docs/" + doc.slug, origin);
        /** 原稿分别存放在编号目录，文件名不使用上传者提供的路径。 */
        function add(name: string, input: Record<string, unknown>) {
            const record = { ...doc, ...input };
            const ext = record.contentFormat === "html" ? ".html" : ".md";
            files.add(folder + "/" + name + ext, Buffer.from(record.content));
            for (const url of documentReferences(
                record.content,
                record.contentFormat,
                pageLinks(record.links),
            ).images) {
                const id = managedImage(url, base.href);
                if (id) media.add(id);
            }
        }
        add("original", {});
        if (doc.draft) add("draft", JSON.parse(doc.draft));
        const history = revisions.get("doc:" + doc.id) ?? [];
        history.forEach((r, n) => add("revision-" + (n + 1), JSON.parse(r.snapshot)));
        files.add(folder + "/metadata.json", Buffer.from(JSON.stringify({ ...doc, history }, null, 2)));
    }
    for (const id of media) {
        const image = await tx.media.findUnique({ where: { id } });
        if (image) files.add("media/" + id, Buffer.from(image.bytes));
        else missing.push("/media/" + id);
    }
    if (missing.length) files.add("missing-images.json", Buffer.from(JSON.stringify(missing, null, 2)));
    return pack(files);
}

/** 把旧手册变成文章草稿，保留版本、配图和跨篇链接；所有更改与整站恢复共用事务。 */
export async function migrateManuals(tx: Transaction, manuals: Manual[], origin: string) {
    const products = await tx.product.findMany();
    const posts = await tx.post.findMany();
    const used = new Set(posts.map((p) => p.slug));
    const paths = new Map(products.map((p) => ["/products/" + p.slug, "/projects/" + p.slug]));
    const plans = manuals.map((doc) => {
        const prefix = (doc.owner + "-" + doc.slug).slice(0, 148);
        let slug = prefix;
        for (let n = 2; used.has(slug); n++) slug = prefix + "-" + n;
        used.add(slug);
        const url = "/products/" + doc.owner + "/docs/" + doc.slug;
        paths.set(url, "/blog/" + slug);
        return { doc, slug, url };
    });
    /** 保留原文，通过引用对照表把旧网址和相对章节链接接到迁移后的页面。 */
    function mapped(body: string, format: string, raw: string, base: string) {
        const links = pageLinks(raw);
        renderDocument(body, format, (value) => {
            const key = refKey(value);
            const target = links[key] ?? value;
            if (!target.startsWith("#")) {
                const url = URL.canParse(target, origin + base) ? new URL(target, origin + base) : null;
                if (url?.origin === origin) {
                    let path: string;
                    try {
                        path = decodeURI(url.pathname);
                    } catch {
                        return target;
                    }
                    const next = paths.get(path.replace(/\/$/, ""));
                    if (next) links[key] = next + url.search + url.hash;
                    else if (!target.startsWith("/") && !/^\w+:/.test(target) && !target.startsWith("?"))
                        links[key] = url.pathname + url.search + url.hash;
                }
            }
            return links[key] ?? target;
        });
        return JSON.stringify(links);
    }
    const versions = indexHistory(await tx.revision.findMany());
    // 同步普通页面及其待审稿、历史版本里指向旧手册的链接。
    for (const row of [...products, ...posts]) {
        const project = "name" in row;
        const base = (project ? "/products/" : "/blog/") + row.slug;
        /** 使用当前页的旧地址解析正文，兼容旧修订中只记录变动字段的格式。 */
        function remap(data: {
            description?: string;
            content?: string;
            contentFormat: string;
            links: string;
        }) {
            return mapped(data.description ?? data.content ?? "", data.contentFormat, data.links, base);
        }
        const links = remap(row);
        let draft = row.draft;
        if (draft) {
            const value = JSON.parse(draft);
            draft = JSON.stringify({ ...value, links: remap({ ...row, ...value }) });
        }
        if (links !== row.links || draft !== row.draft) {
            const change = { where: { id: row.id }, data: { links, draft } };
            if (project) await tx.product.update(change);
            else await tx.post.update(change);
        }
        for (const rev of versions.get((project ? "product:" : "post:") + row.id) ?? []) {
            const data = JSON.parse(rev.snapshot);
            const snapshot = JSON.stringify({ ...data, links: remap({ ...row, ...data }) });
            if (snapshot !== rev.snapshot)
                await tx.revision.update({ where: { id: rev.id }, data: { snapshot } });
        }
    }
    for (const { doc, slug, url } of plans) {
        /** 旧手册没有文章发布日期，转换时设置草稿日期，作者发布前可改。 */
        function article(value: Record<string, unknown>) {
            const row = { ...doc, ...value };
            return {
                slug,
                title: row.title,
                content: row.content,
                contentFormat: row.contentFormat,
                sourceFile: row.sourceFile,
                tags: row.kind,
                links: mapped(row.content, row.contentFormat, row.links, url),
            };
        }
        const current = article(doc.draft ? JSON.parse(doc.draft) : {});
        const post = await writePage(tx, "post", null, current, false);
        if (doc.draft)
            await tx.revision.create({
                data: { kind: "post", pageId: post.id, snapshot: JSON.stringify(article({})) },
            });
        for (const rev of versions.get("doc:" + doc.id) ?? []) {
            await tx.revision.update({
                where: { id: rev.id },
                data: {
                    kind: "post",
                    pageId: post.id,
                    snapshot: JSON.stringify(article(JSON.parse(rev.snapshot))),
                },
            });
        }
        const deletedAt = doc.deletedAt ?? doc.parentRemoved;
        if (deletedAt) await tx.post.update({ where: { id: post.id }, data: { deletedAt } });
    }
}
