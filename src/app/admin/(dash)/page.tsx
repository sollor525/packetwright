import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate, parseTags } from "@/lib/utils";
import TrashButton from "@/components/admin/trash-button";
import WithdrawButton from "@/components/admin/withdraw-button";

export const dynamic = "force-dynamic";

/** 读取管理清单，让管理员从草稿或公开版本进入编辑页。 */
export default async function AdminHome({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
    const sp = await searchParams;
    const [products, posts, docs, shots, pending] = await Promise.all([
        prisma.product.findMany({
            where: { deletedAt: null },
            select: {
                id: true,
                slug: true,
                name: true,
                featured: true,
                published: true,
                accent: true,
                category: true,
                version: true,
                status: true,
                editVersion: true,
                _count: { select: { docs: { where: { deletedAt: null } }, shots: true } },
            },
            orderBy: { sort: "asc" },
        }),
        prisma.post.findMany({
            where: { deletedAt: null },
            select: {
                id: true,
                title: true,
                slug: true,
                editVersion: true,
                published: true,
                contentFormat: true,
                tags: true,
                readMinutes: true,
                publishedAt: true,
                views: true,
            },
            orderBy: { publishedAt: "desc" },
        }),
        prisma.doc.count({ where: { deletedAt: null, product: { deletedAt: null } } }),
        prisma.screenshot.count({ where: { product: { deletedAt: null } } }),
        prisma.$queryRaw<
            { id: string }[]
        >`SELECT id FROM Product WHERE draft IS NOT NULL UNION ALL SELECT id FROM Post WHERE draft IS NOT NULL`,
    ]);
    const pendingIds = new Set(pending.map((p) => p.id));

    const totalViews = posts.reduce((s, p) => s + p.views, 0);
    const draftCount =
        products.filter((p) => !p.published).length + posts.filter((p) => !p.published).length;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[22px] font-semibold tracking-tight text-fg">内容概览</h1>
                    <p className="mt-1.5 text-[12.5px] leading-6 text-dim">
                        产品、手册、界面截图与博客文章都在这里维护。草稿可在后台预览，发布后访客才可见。
                    </p>
                </div>
                {sp?.saved && (
                    <span className="rounded-lg border border-brand/25 bg-brand/10 px-3 py-1.5 text-[11.5px] text-brand">
                        已保存
                    </span>
                )}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    {
                        label: "产品",
                        value: products.length,
                        sub: `${products.filter((p) => p.published).length} 个已公开`,
                    },
                    { label: "手册章节", value: docs, sub: "安装 / 配置 / 排错" },
                    { label: "界面截图", value: shots, sub: "图册与正文配图" },
                    {
                        label: "文章阅读",
                        value: totalViews.toLocaleString(),
                        sub: `${posts.length} 篇文章 · ${draftCount} 份草稿`,
                    },
                ].map((s) => (
                    <div key={s.label} className="rounded-xl border border-line bg-panel p-4">
                        <div className="text-[11px] tracking-wide text-faint">{s.label}</div>
                        <div className="stat-value mt-2">{s.value}</div>
                        <div className="mt-1 text-[11px] text-faint">{s.sub}</div>
                    </div>
                ))}
            </div>

            {/* 产品 */}
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                    <h2 className="text-[14px] font-semibold text-fg">产品</h2>
                    <Link
                        href="/admin/products/new"
                        className="shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
                    >
                        + 新建
                    </Link>
                </div>
                <div className="divide-y divide-line">
                    {products.map((p) => (
                        <div
                            key={p.id}
                            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5 transition-colors hover:bg-white/[0.015]"
                        >
                            <span
                                className="h-7 w-[3px] shrink-0 rounded-full"
                                style={{
                                    background:
                                        p.accent === "violet"
                                            ? "#8494ff"
                                            : p.accent === "amber"
                                              ? "#f5b25c"
                                              : "#2fd4b4",
                                }}
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[13.5px] font-medium text-fg">{p.name}</span>
                                    {!p.published && <span className="tag">草稿</span>}
                                    {p.published && pendingIds.has(p.id) && (
                                        <span className="tag !border-warn/30 !text-warn">有未发布修改</span>
                                    )}
                                    {p.version && <span className="tag">{p.version}</span>}
                                    {p.featured && p.published && (
                                        <span className="tag !border-brand/30 !text-brand">首页</span>
                                    )}
                                </div>
                                <div className="mono mt-1 text-[10.5px] text-faint">
                                    /products/{p.slug} · {p._count.docs} 手册 · {p._count.shots} 截图
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <Link
                                    href={`/admin/preview/products/${p.slug}`}
                                    target="_blank"
                                    className="shrink-0 whitespace-nowrap px-1.5 text-[11.5px] text-faint transition-colors hover:text-brand"
                                >
                                    预览 ↗
                                </Link>
                                <Link
                                    href={`/admin/products/${p.id}`}
                                    className="shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
                                >
                                    编辑
                                </Link>
                                {p.published && (
                                    <WithdrawButton
                                        kind="product"
                                        id={p.id}
                                        version={p.editVersion}
                                        title={p.name}
                                    />
                                )}
                                <TrashButton compact kind="product" id={p.id} version={p.editVersion} />
                            </div>
                        </div>
                    ))}
                    {products.length === 0 && (
                        <p className="px-5 py-8 text-center text-[12.5px] text-faint">
                            还没有产品，先新建一个。
                        </p>
                    )}
                </div>
            </section>

            {/* 文章 */}
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
                <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
                    <h2 className="mr-auto text-[14px] font-semibold text-fg">博客文章</h2>
                    <Link
                        href="/admin/posts/import"
                        className="shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
                    >
                        导入文档
                    </Link>
                    <Link
                        href="/admin/posts/new"
                        className="shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
                    >
                        + 新建
                    </Link>
                </div>
                <div className="divide-y divide-line">
                    {posts.map((post) => (
                        <div
                            key={post.id}
                            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5 transition-colors hover:bg-white/[0.015]"
                        >
                            <span className="mono w-[78px] shrink-0 text-[11px] text-faint">
                                {fmtDate(post.publishedAt)}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="truncate text-[13.5px] font-medium text-fg">
                                        {post.title}
                                    </span>
                                    {post.contentFormat === "html" && (
                                        <span className="tag !border-brand-2/30 !text-brand-2">HTML</span>
                                    )}
                                    {!post.published && <span className="tag">草稿</span>}
                                    {post.published && pendingIds.has(post.id) && (
                                        <span className="tag !border-warn/30 !text-warn">有未发布修改</span>
                                    )}
                                </div>
                                <div className="mono mt-1 truncate text-[10.5px] text-faint">
                                    /blog/{post.slug} · {parseTags(post.tags).join(" / ") || "无标签"} ·{" "}
                                    {post.readMinutes} 分钟 · {post.views} 阅读
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <Link
                                    href={`/admin/preview/blog/${post.slug}`}
                                    target="_blank"
                                    className="shrink-0 whitespace-nowrap px-1.5 text-[11.5px] text-faint transition-colors hover:text-brand"
                                >
                                    预览 ↗
                                </Link>
                                <Link
                                    href={`/admin/posts/${post.id}`}
                                    className="shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
                                >
                                    编辑
                                </Link>
                                {post.published && (
                                    <WithdrawButton
                                        kind="post"
                                        id={post.id}
                                        version={post.editVersion}
                                        title={post.title}
                                    />
                                )}
                                <TrashButton compact kind="post" id={post.id} version={post.editVersion} />
                            </div>
                        </div>
                    ))}
                    {posts.length === 0 && (
                        <p className="px-5 py-8 text-center text-[12.5px] text-faint">
                            还没有文章，从「导入文档」开始最快。
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
}
