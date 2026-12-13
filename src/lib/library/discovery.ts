import { Prisma, type Post } from "@prisma/client";
import { listParam, pageWindow, searchTerm, type ListParams } from "../listing";
import { parseTags } from "../utils";
import type { Transaction } from "./pages";

/** 卡片只取公开介绍和首张配图，首页与项目目录共用这一投影。 */
export const projectCardFields = {
    id: true,
    slug: true,
    name: true,
    tagline: true,
    category: true,
    summary: true,
    shots: { select: { imageUrl: true, title: true }, orderBy: [{ sort: "asc" }, { id: "asc" }], take: 1 },
} satisfies Prisma.ProductSelect;

/** 首页优先显示作者推荐。还未选过推荐时，按目录顺序展示最多三个已公开的项目。 */
export async function homeProjects(tx: Transaction) {
    const projects = await tx.product.findMany({
        where: { published: true, deletedAt: null },
        orderBy: [{ featured: "desc" }, { sort: "asc" }, { slug: "asc" }],
        select: { ...projectCardFields, featured: true },
        take: 3,
    });
    const featured = projects.filter((project) => project.featured);
    return { rows: featured.length ? featured : projects, hasFeatured: featured.length > 0 };
}

/** 计数在 SQLite 中是 64 位整数，在分页计算前转换成记录数。 */
type CountRow = { /** 匹配记录数。 */ total: bigint };
/** 笔记列表的公开字段；正文、附件与待审稿始终由详情页单独读取。 */
type NoteRow = Pick<
    Post,
    "id" | "slug" | "title" | "excerpt" | "publishedAt" | "readMinutes" | "views" | "tags"
>;

/** 公开列表搜索按字面匹配，中文与标点可直接输入，英文忽略大小写。字段表达式只由调用代码提供。 */
export function keywordCondition(text: string, fields: Prisma.Sql): Prisma.Sql {
    return text ? Prisma.sql`AND instr(lower(${fields}), lower(${text})) > 0` : Prisma.empty;
}

/** 同一只读快照中取得数量和当前页的项目，任何草稿和回收内容都不进入分类与搜索。 */
export async function browseProjects(tx: Transaction, params: ListParams) {
    const q = searchTerm(params);
    const c = listParam(params, "c");
    const where = Prisma.sql`FROM Product WHERE published = 1 AND deletedAt IS NULL
        ${c ? Prisma.sql`AND category = ${c}` : Prisma.empty}
        ${keywordCondition(q, Prisma.sql`name || char(10) || slug || char(10) || tagline || char(10) || summary || char(10) || category || char(10) || enName`)}`;
    const [[count], categories] = await Promise.all([
        tx.$queryRaw<CountRow[]>`SELECT count(*) AS total ${where}`,
        tx.product.groupBy({
            by: ["category"],
            where: { published: true, deletedAt: null },
            _count: { _all: true },
            orderBy: { category: "asc" },
        }),
    ]);
    const total = Number(count.total);
    const size = 12;
    const { page, pages, offset } = pageWindow(params, total, size);
    const ids = await tx.$queryRaw<
        { id: string }[]
    >`SELECT id ${where} ORDER BY sort, slug LIMIT ${size} OFFSET ${offset}`;
    // 只为当前页加载图片，保持项目展示顺序在同一排序值下也稳定。
    const rows = ids.length
        ? await tx.product.findMany({
              where: { id: { in: ids.map((row) => row.id) }, published: true, deletedAt: null },
              orderBy: [{ sort: "asc" }, { slug: "asc" }],
              select: projectCardFields,
          })
        : [];
    return { q, c, total, page, pages, rows, categories };
}

/** 读取文章标签与当前页。旧数据里的全角逗号、空格及重复标签沿用现有的标签规则。 */
export async function browseNotes(tx: Transaction, params: ListParams) {
    const q = searchTerm(params);
    const tag = listParam(params, "tag");
    const groups = await tx.post.groupBy({
        by: ["tags"],
        where: { published: true, deletedAt: null },
        _count: { _all: true },
    });
    const counts = new Map<string, number>();
    const matching: string[] = [];
    for (const group of groups) {
        const tags = new Set(parseTags(group.tags));
        for (const name of tags) counts.set(name, (counts.get(name) ?? 0) + group._count._all);
        if (tag && tags.has(tag)) matching.push(group.tags);
    }
    // 传一个绑定参数给 json_each，即使旧库有许多种标签组合，也不会超过 SQLite 的参数数量上限。
    const where = Prisma.sql`FROM Post WHERE published = 1 AND deletedAt IS NULL
        ${tag ? Prisma.sql`AND tags IN (SELECT value FROM json_each(${JSON.stringify(matching)}))` : Prisma.empty}
        ${keywordCondition(q, Prisma.sql`title || char(10) || slug || char(10) || excerpt || char(10) || tags`)}`;
    const [count] = await tx.$queryRaw<CountRow[]>`SELECT count(*) AS total ${where}`;
    const total = Number(count.total);
    const size = 12;
    const { page, pages, offset } = pageWindow(params, total, size);
    const rows = await tx.$queryRaw<
        NoteRow[]
    >`SELECT id,slug,title,excerpt,publishedAt,readMinutes,views,tags ${where}
        ORDER BY publishedAt DESC, slug LIMIT ${size} OFFSET ${offset}`;
    const tags = [...counts].sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
    return { q, tag, total, page, pages, rows, tags };
}
