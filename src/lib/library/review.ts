import { diffLines } from "diff";
import { parseFeatures, toDateInput } from "../utils";
import { z } from "zod";
import { draftView, editGallery, findPage, type PageKind, type Transaction } from "./pages";

/** 变动内容的可读名称；只比较编辑者可以更改的字段。 */
const names: Record<string, string> = {
    name: "项目名称",
    title: "文章标题",
    tagline: "一句话用途",
    summary: "项目摘要",
    excerpt: "文章摘要",
    category: "分类",
    tags: "标签",
    description: "介绍正文",
    content: "文章正文",
    gallery: "图册",
    links: "正文链接和图片地址",
    features: "功能说明",
    contentFormat: "原稿格式",
    version: "版本",
    status: "项目状态",
    stack: "使用的技术",
    enName: "英文名",
    demoUrl: "演示链接",
    repoUrl: "源码链接",
    featured: "首页推荐",
    sort: "展示顺序",
    publishedAt: "发布日期",
    readMinutes: "阅读分钟数",
    accent: "配色",
    sourceFile: "导入来源",
};

/** 将图册、链接及正文转成按行可读的值，过滤内部编号，保留截图顺序。 */
function fieldText(key: string, obj: Record<string, unknown>) {
    const value = obj[key];
    if (value == null) return "";
    if (key === "gallery")
        return z
            .array(
                z.object({
                    id: z.string().optional(),
                    title: z.string(),
                    caption: z.string().optional(),
                    imageUrl: z.string(),
                    sort: z.number().default(0),
                }),
            )
            .parse(value)
            .sort((a, b) => a.sort - b.sort || (a.id ?? "").localeCompare(b.id ?? ""))
            .map((s, i) =>
                [String(i + 1) + ". " + s.title, s.caption, s.imageUrl].filter(Boolean).join(" · "),
            )
            .join("\n");
    if (key === "links")
        return Object.entries(z.record(z.string()).parse(JSON.parse(String(value) || "{}")))
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([a, b]) => a + " → " + b)
            .join("\n");
    if (key === "features") {
        return parseFeatures(String(value))
            .map((f) => [f.title, f.desc].filter(Boolean).join(" · "))
            .join("\n");
    }
    if (key === "publishedAt") return toDateInput(value instanceof Date ? value : String(value));
    if (key === "featured") return value ? "是" : "否";
    const text = String(value).replace(/\r\n/g, "\n");
    return (key === "content" || key === "description") && obj.contentFormat === "html"
        ? text.replace(/(<\/(?:p|div|h[1-6]|li|tr|section)>)(?=<)/gi, "$1\n")
        : text;
}

/** 仅列出编辑字段的差异；超大改写超出逐行比较预算时，返回该字段完整的新旧文本。 */
export function compareEditions(before: Record<string, unknown>, after: Record<string, unknown>) {
    return Object.entries(names).flatMap(([key, label]) => {
        const a = fieldText(key, before),
            b = fieldText(key, after);
        if (a === b) return [];
        // 末行后新增段落时，原末行的换行符不应被标成正文改写。
        const parts = diffLines(a, b, { timeout: 100, maxEditLength: 2000, ignoreNewlineAtEof: true }) ?? [
            { value: a, removed: true, added: false },
            { value: b, added: true, removed: false },
        ];
        const changes = parts
            .filter((p) => p.value && (p.added || p.removed))
            .map((p) => ({ added: !!p.added, text: p.value }));
        return changes.length ? [{ key, label, changes }] : [];
    });
}

/** 在同一快照读取公开版、工作稿与选中的历史；拒绝跨页面使用修订编号。 */
export async function reviewPage(tx: Transaction, kind: PageKind, id: string, revision?: string) {
    const row = await findPage(tx, kind, id);
    if (!row || row.deletedAt) return null;
    const working = draftView(row);
    const gallery =
        "name" in row
            ? await tx.screenshot.findMany({
                  where: { productId: id },
                  orderBy: [{ sort: "asc" }, { id: "asc" }],
              })
            : [];
    const live = { ...row, ...("name" in row ? { gallery } : {}) };
    const draft = { ...working, ...("name" in row ? { gallery: editGallery(row, gallery) } : {}) };
    const history = revision
        ? await tx.revision.findFirst({ where: { id: revision, kind, pageId: id } })
        : null;
    if (revision && !history) return null;
    const from = revision ? draft : row.published ? live : {};
    const to = history ? JSON.parse(history.snapshot) : draft;
    return {
        title: "name" in working ? working.name : working.title,
        published: row.published,
        version: row.editVersion,
        date: history?.createdAt,
        changes: compareEditions(from, to),
    };
}
