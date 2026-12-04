import { createHash } from "node:crypto";
import type { PageKind, PageRow, Transaction } from "./pages";
import { draftView } from "./pages";

/** 导入页面的身份。目录只读取匹配所需的字段，确有章节引用时才读取正文。 */
export type CatalogItem = {
    /** 页面类型、产品路径段及规范网址共同确定引用目标。 */ kind: PageKind;
    /** 所属产品，博客为空。 */ group: string;
    /** 站内网址。 */ url: string;
    /** 当前编辑标题。 */ title: string;
    /** 资料包内的源路径。 */ source: string;
    /** 产品已有摘要，更新介绍时沿用。 */ summary: string;
    /** 自身或所属产品处于回收站，网址仍被保留。 */ removed: boolean;
    /** 当前记录的身份和版本；按需查询时还包含完整正文。 */ row:
        Pick<PageRow, "id" | "slug" | "editVersion"> | PageRow;
    /** 已按需读取的当前编辑版章节。 */ anchors?: Set<string>;
};

/** 返回全部或所选页面的完整记录，用于导出、备份和少数需要解析章节的目标。 */
export async function catalog(tx: Transaction, selected?: Set<string>, includeRemoved = false) {
    const ids = (kind: PageKind) =>
        selected
            ? {
                  in: [...selected]
                      .filter((k) => k.startsWith(kind + ":"))
                      .map((k) => k.slice(kind.length + 1)),
              }
            : undefined;
    const active = includeRemoved ? undefined : null;
    const [products, docs, posts] = await Promise.all([
        tx.product.findMany({ where: { id: ids("product"), deletedAt: active } }),
        tx.doc.findMany({
            where: { id: ids("doc"), deletedAt: active, product: { deletedAt: active } },
            include: { product: { select: { slug: true, deletedAt: true, published: true } } },
        }),
        tx.post.findMany({ where: { id: ids("post"), deletedAt: active } }),
    ]);
    return [
        ...products.map((row) => {
            const edit = draftView(row);
            return {
                kind: "product" as const,
                group: row.slug,
                url: "/products/" + row.slug,
                title: edit.name,
                source: edit.sourceFile,
                summary: edit.summary,
                removed: !!row.deletedAt,
                visible: row.published && !row.deletedAt,
                row,
            };
        }),
        ...docs.map(({ product, ...row }) => {
            const edit = draftView(row);
            return {
                kind: "doc" as const,
                group: product.slug,
                url: "/products/" + product.slug + "/docs/" + row.slug,
                title: edit.title,
                source: edit.sourceFile,
                summary: "",
                removed: !!(row.deletedAt || product.deletedAt),
                visible: row.published && product.published && !row.deletedAt && !product.deletedAt,
                row,
            };
        }),
        ...posts.map((row) => {
            const edit = draftView(row);
            return {
                kind: "post" as const,
                group: "",
                url: "/blog/" + row.slug,
                title: edit.title,
                source: edit.sourceFile,
                summary: "",
                removed: !!row.deletedAt,
                visible: row.published && !row.deletedAt,
                row,
            };
        }),
    ];
}

/** SQLite 只返回清单需要的编辑字段，即使旧草稿较长也不会把原稿传回 Node。 */
export async function importCatalog(tx: Transaction) {
    const rows = await tx.$queryRaw<
        {
            id: string;
            slug: string;
            editVersion: string;
            kind: PageKind;
            owner: string;
            title: string;
            source: string;
            summary: string;
            removed: bigint;
            liveTitle: string;
            visible: bigint;
            hasDraft: bigint;
        }[]
    >`
        SELECT id, slug, editVersion, 'product' AS kind, slug AS owner, COALESCE(json_extract(draft,'$.name'),name) AS title,
            COALESCE(json_extract(draft,'$.sourceFile'),sourceFile) AS source, COALESCE(json_extract(draft,'$.summary'),summary) AS summary,
            deletedAt IS NOT NULL AS removed, name AS liveTitle, published AND deletedAt IS NULL AS visible, (draft IS NOT NULL OR NOT published) AS hasDraft FROM Product
        UNION ALL SELECT d.id,d.slug,d.editVersion,'doc',p.slug,COALESCE(json_extract(d.draft,'$.title'),d.title),
            COALESCE(json_extract(d.draft,'$.sourceFile'),d.sourceFile),'',d.deletedAt IS NOT NULL OR p.deletedAt IS NOT NULL,d.title,d.published AND p.published AND d.deletedAt IS NULL AND p.deletedAt IS NULL,(d.draft IS NOT NULL OR NOT d.published) FROM Doc d JOIN Product p ON p.id=d.productId
        UNION ALL SELECT id,slug,editVersion,'post','',COALESCE(json_extract(draft,'$.title'),title),
            COALESCE(json_extract(draft,'$.sourceFile'),sourceFile),'',deletedAt IS NOT NULL,title,published AND deletedAt IS NULL,(draft IS NOT NULL OR NOT published) FROM Post`;
    return rows.map(
        ({
            id,
            slug,
            editVersion,
            kind,
            owner,
            title,
            source,
            summary,
            removed,
            liveTitle,
            visible,
            hasDraft,
        }) => ({
            row: { id, slug, editVersion },
            kind,
            group: owner,
            title,
            source,
            summary,
            removed: !!removed,
            liveTitle,
            visible: !!visible,
            hasDraft: !!hasDraft,
            anchors: undefined as Set<string> | undefined,
            url:
                kind === "post"
                    ? "/blog/" + slug
                    : "/products/" + owner + (kind === "doc" ? "/docs/" + slug : ""),
        }),
    );
}

/** 生成与查询顺序无关的版本摘要，数据库一致性检查不需要重新解析正文。 */
export function stamp(rows: { id: string; editVersion: string }[]) {
    return createHash("sha256")
        .update(JSON.stringify(rows.map((r) => [r.id, r.editVersion]).sort()))
        .digest("hex");
}

/** 取得所有页面的轻量版本；持有写锁时仅核对编号和版本。 */
export async function databaseStamp(tx: Transaction) {
    return stamp(
        await tx.$queryRaw<
            { id: string; editVersion: string }[]
        >`SELECT id,editVersion FROM Product UNION ALL SELECT id,editVersion FROM Doc UNION ALL SELECT id,editVersion FROM Post`,
    );
}
