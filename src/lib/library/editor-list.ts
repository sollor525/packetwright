import { Prisma } from "@prisma/client";
import { listParam, pageWindow, searchTerm, type ListParams } from "../listing";
import { keywordCondition } from "./discovery";
import type { PageKind, Transaction } from "./pages";

/** 编辑清单中的一行。版本号用于现有撤回及回收操作的并发校验。 */
type EditorRow = {
    /** 页面在对应表内的编号。 */ id: string;
    /** 项目或文章。 */ kind: PageKind;
    /** 固定网址段。 */ slug: string;
    /** 草稿优先的编辑标题。 */ title: string;
    /** 项目分类或文章标签。 */ topic: string;
    /** 已发布、草稿或已有公开版且另有修改。 */ state: "published" | "draft" | "changed";
    /** 打开本页时的编辑版本。 */ editVersion: string;
    /** SQLite 返回的首页推荐标记，文章恒为零。 */ featured: bigint;
    /** 工作稿中的产品版本，文章为空。 */ version: string;
    /** SQLite 日期可来自 Prisma 的毫秒时间戳或旧库日期字符串。 */ moment: bigint | Date | string | null;
    /** 目录中项目的排序值；文章恒为零。 */ priority: bigint;
    /** 截图行数，只有项目使用。 */ shots: bigint;
    /** 累计阅读量，只有文章使用。 */ views: bigint;
    /** 文章的预计阅读分钟数。 */ minutes: bigint;
    /** 当前待编辑的文章格式。 */ format: string;
};

/** 所有可管理内容的数量，不受当前页和搜索条件影响。 */
type EditorStats = {
    /** 未进回收站的项目数。 */ projects: bigint;
    /** 未进回收站的文章数。 */ notes: bigint;
    /** 没有公开版本的项目和文章数。 */ drafts: bigint;
    /** 已公开且另有待发布修改的记录数。 */ changed: bigint;
    /** 未进回收站的文章累计阅读量。 */ views: bigint;
    /** 未进回收站的项目在主表图册中的截图数。 */ shots: bigint;
};

/** 仅供已登录的后台调用。在同一事务内按工作稿、公开标题、网址和分类查找可编辑内容。 */
export async function browseEditor(tx: Transaction, params: ListParams) {
    const q = searchTerm(params);
    const rawKind = listParam(params, "kind");
    const rawState = listParam(params, "state");
    const kind = rawKind === "product" || rawKind === "post" ? rawKind : "";
    const state = rawState === "published" || rawState === "draft" || rawState === "changed" ? rawState : "";
    const [stats] = await tx.$queryRaw<EditorStats[]>`
        SELECT count(*) FILTER (WHERE kind='product') AS projects, count(*) FILTER (WHERE kind='post') AS notes,
            count(*) FILTER (WHERE published=0) AS drafts, count(*) FILTER (WHERE published=1 AND pending) AS changed,
            coalesce(sum(views),0) AS views,
            (SELECT count(*) FROM Screenshot s JOIN Product p ON p.id=s.productId WHERE p.deletedAt IS NULL) AS shots
        FROM (
            SELECT 'product' AS kind, published, draft IS NOT NULL AS pending, 0 AS views FROM Product WHERE deletedAt IS NULL
            UNION ALL
            SELECT 'post', published, draft IS NOT NULL, views FROM Post WHERE deletedAt IS NULL
        )`;

    // 统计和排序只处理编号与排序字段。只有关键词搜索才需要比较整份修订中的标题或标签。
    const status = Prisma.sql`CASE WHEN published=0 THEN 'draft' WHEN draft IS NOT NULL THEN 'changed' ELSE 'published' END`;
    const stateFilter = state ? Prisma.sql`AND ${status} = ${state}` : Prisma.empty;
    const projects = Prisma.sql`SELECT id, slug, 'product' AS kind, sort AS priority, NULL AS moment FROM Product
        WHERE deletedAt IS NULL ${stateFilter}
        ${keywordCondition(q, Prisma.sql`name || char(10) || slug || char(10) || coalesce(json_extract(draft,'$.name'),'') || char(10) || coalesce(json_extract(draft,'$.category'),category)`)}`;
    const posts = Prisma.sql`SELECT id, slug, 'post' AS kind, 0 AS priority, publishedAt AS moment FROM Post
        WHERE deletedAt IS NULL ${stateFilter}
        ${keywordCondition(q, Prisma.sql`title || char(10) || slug || char(10) || coalesce(json_extract(draft,'$.title'),'') || char(10) || coalesce(json_extract(draft,'$.tags'),tags)`)}`;
    const candidates =
        kind === "product" ? projects : kind === "post" ? posts : Prisma.sql`${projects} UNION ALL ${posts}`;
    let total = Number(stats.projects) + Number(stats.notes);
    if (q || kind || state) {
        const [count] = await tx.$queryRaw<
            { total: bigint }[]
        >`SELECT count(*) AS total FROM (${candidates})`;
        total = Number(count.total);
    }
    const size = 20;
    const { page, pages, offset } = pageWindow(params, total, size);
    // 先固定当前页，再为这几行读取编辑字段及图册数量；项目在前，文章按发布日期倒序，网址用于打破并列。
    const rows = await tx.$queryRaw<EditorRow[]>`WITH slice AS MATERIALIZED (
            SELECT * FROM (${candidates}) ORDER BY kind DESC, priority, moment DESC, slug LIMIT ${size} OFFSET ${offset}
        )
        SELECT s.id AS id, s.kind AS kind, s.slug AS slug, s.priority AS priority, s.moment AS moment,
            coalesce(json_extract(p.draft,'$.name'),p.name) AS title, coalesce(json_extract(p.draft,'$.category'),p.category) AS topic,
            ${status} AS state, p.editVersion AS editVersion, CAST(p.featured AS INTEGER) AS featured,
            coalesce(json_extract(p.draft,'$.version'),p.version) AS version, 0 AS views, 0 AS minutes, '' AS format,
            (SELECT count(*) FROM Screenshot WHERE productId=s.id) AS shots
        FROM slice s JOIN Product p ON p.id=s.id WHERE s.kind='product'
        UNION ALL
        SELECT s.id, s.kind, s.slug, s.priority, s.moment,
            coalesce(json_extract(n.draft,'$.title'),n.title), coalesce(json_extract(n.draft,'$.tags'),n.tags),
            ${status}, n.editVersion, 0, '', n.views, coalesce(json_extract(n.draft,'$.readMinutes'),n.readMinutes),
            coalesce(json_extract(n.draft,'$.contentFormat'),n.contentFormat), 0
        FROM slice s JOIN Post n ON n.id=s.id WHERE s.kind='post'
        ORDER BY kind DESC, priority, moment DESC, slug`;
    return { q, kind, state, total, page, pages, rows, stats };
}
