import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtDate, parseTags } from "@/lib/utils";
import TrashButton from "@/components/admin/trash-button";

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

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[22px] font-semibold tracking-tight text-fg">内容概览</h1>
                    <p className="mt-1 text-[12.5px] text-[#64748b]">
                        产品、手册、界面截图、博客文章都在这里维护，草稿可在后台预览，发布后访客可见。
                    </p>
                </div>
                {sp?.saved && (
                    <span className="rounded-lg border border-[#1e5148] bg-[#0d2b28] px-3 py-1.5 text-[11.5px] text-brand">
                        已保存
                    </span>
                )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                    {
                        label: "产品",
                        value: products.length,
                        sub: `${products.filter((p) => p.featured && p.published).length} 个首页展示`,
                    },
                    { label: "文档", value: docs, sub: "手册/部署/配置/API" },
                    { label: "界面截图", value: shots, sub: "SVG / PNG" },
                    { label: "文章阅读", value: totalViews.toLocaleString(), sub: `${posts.length} 篇文章` },
                ].map((s) => (
                    <div key={s.label} className="rounded-xl border border-line bg-[#0b1220] p-4">
                        <div className="mono text-[10px] tracking-[0.14em] text-[#42536b]">
                            {s.label.toUpperCase()}
                        </div>
                        <div className="mono mt-2 text-[26px] font-semibold text-fg">{s.value}</div>
                        <div className="mt-1 text-[11px] text-[#64748b]">{s.sub}</div>
                    </div>
                ))}
            </div>

            {/* 产品 */}
            <section className="overflow-hidden rounded-xl border border-line bg-[#0b1220]">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                    <h2 className="text-[14px] font-semibold text-fg">产品</h2>
                    <Link
                        href="/admin/products/new"
                        className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                    >
                        + 新建
                    </Link>
                </div>
                <div className="divide-y divide-line">
                    {products.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                            <span
                                className="h-8 w-1 rounded-full"
                                style={{
                                    background:
                                        p.accent === "violet"
                                            ? "#8b9cff"
                                            : p.accent === "amber"
                                              ? "#ffb84d"
                                              : "#2ee6c8",
                                }}
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-[13.5px] font-medium text-fg">{p.name}</span>
                                    {(!p.published || pendingIds.has(p.id)) && (
                                        <span className="tag">待发布草稿</span>
                                    )}
                                    {p.version && <span className="tag">{p.version}</span>}
                                    {p.featured && p.published && (
                                        <span className="tag !border-brand/30 !text-brand">首页</span>
                                    )}
                                </div>
                                <div className="mono mt-1 text-[10.5px] text-[#5f728c]">
                                    /products/{p.slug} · {p._count.docs} 文档 · {p._count.shots} 截图
                                </div>
                            </div>
                            <Link
                                href={`/admin/preview/products/${p.slug}`}
                                target="_blank"
                                className="text-[11.5px] text-[#64748b] hover:text-brand"
                            >
                                预览 ↗
                            </Link>
                            <Link
                                href={`/admin/products/${p.id}`}
                                className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                            >
                                编辑
                            </Link>
                            <TrashButton kind="product" id={p.id} version={p.editVersion} />
                        </div>
                    ))}
                    {products.length === 0 && (
                        <p className="px-5 py-6 text-[12.5px] text-[#64748b]">还没有产品，先新建一个。</p>
                    )}
                </div>
            </section>

            {/* 文章 */}
            <section className="overflow-hidden rounded-xl border border-line bg-[#0b1220]">
                <div className="flex items-center gap-2 border-b border-line px-5 py-4">
                    <h2 className="mr-auto text-[14px] font-semibold text-fg">博客文章</h2>
                    <Link
                        href="/admin/posts/import"
                        className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                    >
                        导入文档
                    </Link>
                    <Link
                        href="/admin/posts/new"
                        className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                    >
                        + 新建
                    </Link>
                </div>
                <div className="divide-y divide-line">
                    {posts.map((post) => (
                        <div key={post.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                            <span className="mono w-[84px] shrink-0 text-[11px] text-[#5f728c]">
                                {fmtDate(post.publishedAt)}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="truncate text-[13.5px] font-medium text-fg">
                                        {post.title}
                                    </span>
                                    {post.contentFormat === "html" && (
                                        <span className="tag !border-[#3b3f7a] !text-[#9aa6ff]">HTML</span>
                                    )}
                                    {(!post.published || pendingIds.has(post.id)) && (
                                        <span className="tag !border-[#4d3a1c] !text-[#ffb84d]">草稿</span>
                                    )}
                                </div>
                                <div className="mono mt-1 text-[10.5px] text-[#5f728c]">
                                    /blog/{post.slug} · {parseTags(post.tags).join(" / ") || "无标签"} ·{" "}
                                    {post.readMinutes} min · {post.views} 阅读
                                </div>
                            </div>
                            <Link
                                href={`/admin/preview/blog/${post.slug}`}
                                target="_blank"
                                className="text-[11.5px] text-[#64748b] hover:text-brand"
                            >
                                预览 ↗
                            </Link>
                            <Link
                                href={`/admin/posts/${post.id}`}
                                className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                            >
                                编辑
                            </Link>
                            <TrashButton kind="post" id={post.id} version={post.editVersion} />
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}
