import { randomUUID } from "node:crypto";
import type { Doc, Post, Prisma, Product } from "@prisma/client";
import { z } from "zod";
import { documentReferences } from "./document";

/** 页面类别决定编辑字段和网址，事务由调用者持有。 */
export const kinds = z.enum(["product", "doc", "post"]);
export type PageKind = z.infer<typeof kinds>;
export type PageRow = Product | Doc | Post;
export type Transaction = Prisma.TransactionClient;

/** 固定网址只允许一个路径段，中文标题可以保留。 */
export const slugField = z
    .string()
    .min(1)
    .max(160)
    .regex(/^[\p{L}\p{N}_-]+$/u, "网址只能包含文字、数字、短横线和下划线");

/** 将浏览器编码的网址段还原为库内的固定名称。无效编码用空名称查询，页面按缺失处理。 */
export function routeSlug(segment: string) {
    try {
        return decodeURIComponent(segment);
    } catch {
        return "";
    }
}
const common = {
    slug: slugField,
    contentFormat: z.enum(["markdown", "html"]).default("markdown"),
    sourceFile: z.string().max(1024).default(""),
    links: z.string().default("{}"),
};
/** 截图随产品正文一起审核；编号在本产品草稿及历史版本之间稳定。 */
const galleryField = z.array(
    z.object({
        /** 本站分配的图片展示编号。 */ id: z.string().default(() => randomUUID()),
        /** 在界面或离线资料显示的标题。 */ title: z.string(),
        /** 帮助访客读图的说明。 */ caption: z.string().default(""),
        /** 站内路径、旧稿相对图片地址、网页图片或内嵌图。 */
        imageUrl: z
            .string()
            .min(1)
            .refine((value) => {
                if (/^data:image\/(png|jpeg|gif|webp|avif|svg\+xml)[;,]/i.test(value)) return true;
                try {
                    return ["http:", "https:"].includes(
                        new URL(value, "https://packetwright.invalid/").protocol,
                    );
                } catch {
                    return false;
                }
            }, "请填写有效的图片地址。"),
        /** 从小到大显示。 */ sort: z.number().int().default(0),
    }),
);
export type Gallery = z.infer<typeof galleryField>;

/** 从待审产品修订或当前截图行读取实际编辑中的图册。 */
export function editGallery(product: Product, shots: Gallery) {
    return galleryField.parse(product.draft ? (JSON.parse(product.draft).gallery ?? shots) : shots);
}

const productFields = z.object({
    gallery: galleryField.optional(),
    ...common,
    name: z.string().min(1),
    category: z.string().default("网络安全"),
    tagline: z.string().default(""),
    summary: z.string().default(""),
    description: z.string().default(""),
    enName: z.string().default(""),
    status: z.string().default(""),
    version: z.string().default(""),
    stack: z.string().default(""),
    demoUrl: z.string().default(""),
    repoUrl: z.string().default(""),
    features: z.string().default("[]"),
    accent: z.string().default("cyan"),
    featured: z.boolean().default(true),
    sort: z.number().int().default(0),
});
const docFields = z.object({
    ...common,
    productId: z.string().min(1),
    title: z.string().min(1),
    content: z.string().default(""),
    kind: z.string().default("使用手册"),
    sort: z.number().int().default(0),
});
const postFields = z.object({
    ...common,
    title: z.string().min(1),
    content: z.string().default(""),
    excerpt: z.string().default(""),
    tags: z.string().default(""),
    publishedAt: z.coerce.date().default(() => new Date()),
    readMinutes: z.number().int().min(1).default(1),
});

/** 合并管理员正在编辑的版本；公开查询始终使用主记录。 */
export function draftView<T extends PageRow>(row: T): T {
    if (!row.draft) return row;
    const fields = JSON.parse(row.draft);
    if (fields.publishedAt) fields.publishedAt = new Date(fields.publishedAt);
    return {
        ...row,
        ...fields,
        id: row.id,
        slug: row.slug,
        editVersion: row.editVersion,
        deletedAt: row.deletedAt,
    };
}

/** 按内容类别读取同一事务中的主记录；找不到时返回 null。 */
export function findPage(tx: Transaction, kind: PageKind, id: string): Promise<PageRow | null> {
    if (kind === "product") return tx.product.findUnique({ where: { id } });
    if (kind === "doc") return tx.doc.findUnique({ where: { id } });
    return tx.post.findUnique({ where: { id } });
}

/** 将受控编辑字段写入草稿或正式版；发布替换和归档共用事务，旧链接始终有效。 */
export async function writePage(
    tx: Transaction,
    kind: PageKind,
    id: string | null,
    patch: Record<string, unknown>,
    publish: boolean,
    expectedVersion?: string,
) {
    // 写入意图先取得 SQLite 写锁，校验与实际写入之间不会被另一窗口插入修改。
    await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
    const row = id ? await findPage(tx, kind, id) : null;
    if (id && (!row || row.deletedAt)) throw new Error("页面已被移除，请核对回收站。");
    if (row && expectedVersion !== undefined && expectedVersion !== row.editVersion) {
        throw new Error("其他窗口或导入操作已更新这份资料。当前输入已保留，请打开最新版本核对后再保存。");
    }
    if (kind === "doc") {
        const productId = String(patch.productId ?? (row && "productId" in row ? row.productId : ""));
        if (
            !(await tx.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } }))
        ) {
            throw new Error("所属产品已被移除，请先恢复产品。");
        }
    }
    const schema = kind === "product" ? productFields : kind === "doc" ? docFields : postFields;
    const liveShots =
        kind === "product" && row
            ? await tx.screenshot.findMany({ where: { productId: row.id }, orderBy: { sort: "asc" } })
            : [];
    const merged = {
        ...(kind === "product" ? { gallery: galleryField.parse(liveShots) } : {}),
        ...(row ? draftView(row) : {}),
        ...patch,
        ...(row ? { slug: row.slug } : {}),
    };
    const fields = schema.parse(merged);
    if (publish) {
        const content = "description" in fields ? fields.description : fields.content;
        fields.links = JSON.stringify(
            documentReferences(content, fields.contentFormat, pageLinks(fields.links)).links,
        );
    }
    // 已公开内容独立保存待审版本，编辑时访客仍能阅读上一版。
    const pending = row?.published && !publish;
    if (row?.published && publish) {
        await tx.revision.create({
            data: {
                kind,
                pageId: row.id,
                snapshot: JSON.stringify(
                    schema.parse({ ...row, ...(kind === "product" ? { gallery: liveShots } : {}) }),
                ),
            },
        });
    }
    const editVersion = randomUUID();
    const state = { draft: null, published: publish, editVersion };
    const draft = { draft: JSON.stringify(fields), editVersion };
    if (kind === "product") {
        const { gallery, ...info } = productFields.parse(fields);
        const data = { ...info, ...state };
        const product = row
            ? await tx.product.update({ where: { id: row.id }, data: pending ? draft : data })
            : await tx.product.create({ data });
        if (
            !pending &&
            gallery &&
            JSON.stringify(gallery) !== JSON.stringify(galleryField.parse(liveShots))
        ) {
            // 图册与正文切换在同一事务；从旧版本恢复的展示编号也只归属当前产品。
            await tx.screenshot.deleteMany({ where: { productId: product.id } });
            await tx.screenshot.createMany({
                data: gallery.map((shot) => ({ ...shot, productId: product.id })),
            });
        }
        return product;
    }
    if (kind === "doc") {
        const data = { ...docFields.parse(fields), ...state };
        return row
            ? tx.doc.update({ where: { id: row.id }, data: pending ? draft : data })
            : tx.doc.create({ data });
    }
    const data = { ...postFields.parse(fields), ...state };
    return row
        ? tx.post.update({ where: { id: row.id }, data: pending ? draft : data })
        : tx.post.create({ data });
}

/** 取出已保存的引用对照表，拒绝无效备份或损坏的 JSON。 */
export function pageLinks(serialized: string): Record<string, string> {
    return Object.assign(Object.create(null), z.record(z.string()).parse(JSON.parse(serialized || "{}")));
}
