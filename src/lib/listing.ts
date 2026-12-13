/** Next.js 查询参数允许同名参数重复。列表只使用其第一个值。 */
export type ListParams = Record<string, string | string[] | undefined>;

/** 读取查询参数并去除两端空白；缺失时按未筛选处理。 */
export function listParam(params: ListParams, name: string): string {
    const raw = params[name];
    return (Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "")).trim();
}

/** 关键词上限为 120 个 UTF-16 代码单元，与搜索框的最大输入长度一致。 */
export function searchTerm(params: ListParams): string {
    return listParam(params, "q").slice(0, 120);
}

/** 将网页页码限制在现有结果内；清空或无效页码从首页开始。 */
export function pageWindow(params: ListParams, total: number, size: number) {
    const value = listParam(params, "page");
    const requested = /^[1-9]\d*$/.test(value) ? Number(value) : 1;
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.min(requested, pages);
    return { page, pages, offset: (page - 1) * size };
}

/** 筛选条件写进网址供分享和返回；切换条件时默认回到第一页。 */
export function listUrl(path: string, filters: Record<string, string>, page = 1): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value) query.set(key, value);
    }
    if (page > 1) query.set("page", String(page));
    return query.size ? path + "?" + query.toString() : path;
}
