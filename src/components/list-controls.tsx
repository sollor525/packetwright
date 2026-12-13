import Link from "next/link";
import { listUrl } from "@/lib/listing";

/** 在一页里搜索与换页时共用已经生效的条件。 */
type FilterProps = {
    /** 列表所在站内路由。 */ path: string;
    /** 以网址参数名保存的当前条件，q 表示关键词。 */ filters: Record<string, string>;
};

/** 提交到当前服务端列表；公开目录把现有分类作为隐藏字段保留，后台可同时选择类型和状态。 */
export function ListSearch({
    path,
    filters,
    label,
    hint,
    children,
}: FilterProps & {
    /** 可见的关键词输入标签。 */ label: string;
    /** 帮助读者理解可搜索的字段。 */ hint: string;
    /** 后台可选的类型与状态控件，自行提交同名字段。 */ children?: React.ReactNode;
}) {
    const active = Object.values(filters).some(Boolean);
    return (
        <search className="list-search" aria-label={label}>
            <form key={listUrl(path, filters)} action={path} method="get" className="search-controls">
                <label className="query-field" htmlFor="list-keyword">
                    <span>{label}</span>
                    <input
                        id="list-keyword"
                        type="search"
                        name="q"
                        defaultValue={filters.q}
                        placeholder={hint}
                        maxLength={120}
                        enterKeyHint="search"
                        autoCapitalize="none"
                        spellCheck={false}
                    />
                </label>
                {children ??
                    Object.entries(filters)
                        .filter(([key, value]) => key !== "q" && value)
                        .map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
                <button type="submit" className="query-submit">
                    搜索
                </button>
                {active && (
                    <Link className="filter-reset" href={path}>
                        清除筛选
                    </Link>
                )}
            </form>
        </search>
    );
}

/** 分类和标签是可收藏的普通链接。打开其他条件时回到第一页，保留关键词。 */
export function Facets({
    path,
    filters,
    field,
    label,
    options,
}: FilterProps & {
    /** 分类或标签在网址中原有的参数名。 */ field: "c" | "tag";
    /** 筛选导航的无障碍名称。 */ label: string;
    /** 每项的公开名称和公开记录数。 */ options: [string, number][];
}) {
    if (!options.length && !filters[field]) return null;
    const selected = filters[field];
    // 收起较长的标签表，当前选项始终留在第一行供读者确认。
    const visible = options.filter(([name], i) => i < 7 || name === selected);
    const others = options.filter(([name], i) => i >= 7 && name !== selected);
    /** 生成包含当前关键词的筛选链接，辅助阅读器也能识别已选项。 */
    function item(name: string, count?: number) {
        return (
            <Link
                key={name}
                href={listUrl(path, { ...filters, [field]: name })}
                className={"facet-link" + (selected === name ? " is-selected" : "")}
                aria-current={selected === name ? "true" : undefined}
            >
                {name || "全部"}
                {count !== undefined && <small>{count}</small>}
            </Link>
        );
    }
    return (
        <nav aria-label={label} className="facets">
            {item("")}
            {visible.map(([name, count]) => item(name, count))}
            {selected && !options.some(([name]) => name === selected) && item(selected, 0)}
            {others.length > 0 && (
                <details className="extra-facets">
                    <summary>更多{label}</summary>
                    <div>{others.map(([name, count]) => item(name, count))}</div>
                </details>
            )}
        </nav>
    );
}

/** 相邻页使用真实链接，浏览器后退、刷新或关闭脚本都能复现当前页。 */
export function ListPager({
    path,
    filters,
    page,
    pages,
}: FilterProps & {
    /** 当前页，从 1 开始。 */ page: number;
    /** 匹配范围内的总页数。 */ pages: number;
}) {
    if (pages <= 1) return null;
    return (
        <nav aria-label="结果分页" className="list-pager">
            {page > 1 && (
                <Link rel="prev" href={listUrl(path, filters, page - 1)}>
                    ← 上一页
                </Link>
            )}
            <span>
                第 {page} 页，共 {pages} 页
            </span>
            {page < pages && (
                <Link rel="next" href={listUrl(path, filters, page + 1)}>
                    下一页 →
                </Link>
            )}
        </nav>
    );
}
