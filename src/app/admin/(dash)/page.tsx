import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/utils";
import { listParam, listUrl, type ListParams } from "@/lib/listing";
import { browseEditor } from "@/lib/library/editor-list";
import { ListPager, ListSearch } from "@/components/list-controls";
import TrashButton from "@/components/admin/trash-button";
import WithdrawButton from "@/components/admin/withdraw-button";

export const dynamic = "force-dynamic";
const stateLabels = { draft: "草稿", changed: "有未发布修改", published: "已发布" } as const;

/** 后台概览在同一数据库快照内读取统计和当前页，作者可用工作稿标题或原公开标题定位资料。 */
export default async function AdminHome({ searchParams }: { searchParams: Promise<ListParams> }) {
    const params = await searchParams;
    const data = await prisma.$transaction((tx) => browseEditor(tx, params));
    const filters = { q: data.q, kind: data.kind, state: data.state };
    const stats = data.stats;
    return (
        <div className="admin-content">
            <header className="admin-heading">
                <div>
                    <h1>内容概览</h1>
                    <p>查找项目和文章，核对草稿与已发布的修改。</p>
                </div>
            </header>
            {listParam(params, "saved") && (
                <p role="status" className="text-brand">
                    已保存。
                </p>
            )}
            <div className="admin-totals">
                <Link href={listUrl("/admin", { kind: "product" })}>
                    <span>项目</span>
                    <strong>{String(stats.projects)}</strong>
                    <small>{String(stats.shots)} 张图册截图</small>
                </Link>
                <Link href={listUrl("/admin", { kind: "post" })}>
                    <span>文章</span>
                    <strong>{String(stats.notes)}</strong>
                    <small>累计 {Number(stats.views).toLocaleString()} 次阅读</small>
                </Link>
                <Link href={listUrl("/admin", { state: "draft" })}>
                    <span>草稿</span>
                    <strong>{String(stats.drafts)}</strong>
                    <small>当前仅后台可见</small>
                </Link>
                <Link href={listUrl("/admin", { state: "changed" })}>
                    <span>有未发布修改</span>
                    <strong>{String(stats.changed)}</strong>
                    <small>已有公开版本</small>
                </Link>
            </div>

            <ListSearch path="/admin" filters={filters} label="搜索内容" hint="标题、网址、分类或标签">
                <div className="choice-field">
                    <label htmlFor="filter-kind">内容类型</label>
                    <select id="filter-kind" name="kind" defaultValue={data.kind}>
                        <option value="">全部类型</option>
                        <option value="product">项目</option>
                        <option value="post">文章</option>
                    </select>
                </div>
                <div className="choice-field">
                    <label htmlFor="filter-state">发布状态</label>
                    <select id="filter-state" name="state" defaultValue={data.state}>
                        <option value="">全部状态</option>
                        <option value="draft">草稿</option>
                        <option value="changed">有未发布修改</option>
                        <option value="published">已发布（无待审修改）</option>
                    </select>
                </div>
            </ListSearch>

            <section aria-labelledby="manage-list-title" className="admin-result">
                <div className="reading-heading">
                    <h2 id="manage-list-title">内容列表</h2>
                    <span>共 {data.total} 项</span>
                </div>
                {data.rows.length ? (
                    <ul>
                        {data.rows.map((row) => {
                            const project = row.kind === "product";
                            const preview = "/admin/preview/" + (project ? "products/" : "blog/") + row.slug;
                            const editor = "/admin/" + (project ? "products/" : "posts/") + row.id;
                            const url = (project ? "/projects/" : "/blog/") + row.slug;
                            const articleDate = row.moment
                                ? fmtDate(
                                      new Date(
                                          typeof row.moment === "bigint" ? Number(row.moment) : row.moment,
                                      ),
                                  )
                                : "";
                            const details = project
                                ? [row.topic, row.version, String(row.shots) + " 张截图"]
                                : [
                                      articleDate,
                                      row.topic,
                                      row.format === "html" ? "HTML" : "",
                                      String(row.minutes) + " 分钟",
                                      String(row.views) + " 阅读",
                                  ];
                            return (
                                <li key={row.kind + row.id} className="manage-row">
                                    <div className="manage-copy">
                                        <div className="manage-title">
                                            <Link href={editor}>{row.title}</Link>
                                            <span className={"content-state state-" + row.state}>
                                                {stateLabels[row.state]}
                                            </span>
                                            {project && !!row.featured && row.state !== "draft" && (
                                                <span className="featured-mark">首页推荐</span>
                                            )}
                                        </div>
                                        <p>
                                            {[project ? "项目" : "文章", ...details.filter(Boolean)].join(
                                                " · ",
                                            )}
                                        </p>
                                        <small>{url}</small>
                                    </div>
                                    <div className="manage-actions">
                                        <Link className="manage-edit" href={editor}>
                                            编辑
                                        </Link>
                                        <Link href={preview} target="_blank" rel="noreferrer">
                                            预览 ↗
                                        </Link>
                                        <details className="manage-more">
                                            <summary>更多操作</summary>
                                            <div>
                                                {row.state !== "draft" && (
                                                    <WithdrawButton
                                                        kind={row.kind}
                                                        id={row.id}
                                                        version={row.editVersion}
                                                        title={row.title}
                                                    />
                                                )}
                                                <TrashButton
                                                    compact
                                                    kind={row.kind}
                                                    id={row.id}
                                                    version={row.editVersion}
                                                />
                                            </div>
                                        </details>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="reading-empty">
                        {Object.values(filters).some(Boolean)
                            ? "没有找到匹配的内容。可以清除筛选或使用另一组关键词。"
                            : "目前还没有项目或文章，可以新建或导入文档。"}
                    </p>
                )}
            </section>
            <ListPager path="/admin" filters={filters} page={data.page} pages={data.pages} />
        </div>
    );
}
