import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import type { Metadata } from "next";
import { routeSlug } from "@/lib/library/pages";
import { prisma } from "@/lib/db";
import DocumentBody from "@/components/document-body";

import { fmtDate, parseTags } from "@/lib/utils";
import { ArrowRight } from "@/components/icons";

export const dynamic = "force-dynamic";

/** 按固定网址读取已发布文章，未发布或已撤下时返回空。 */
async function getPost(slug: string) {
    return prisma.post.findUnique({ where: { slug: routeSlug(slug), deletedAt: null, published: true } });
}

/** 仅为可公开阅读的文章生成标题与摘要。 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const post = await getPost(slug);
    if (!post) return { title: "文章不存在" };
    return { title: post.title, description: post.excerpt };
}

/** 展示公开正文、配图和相邻文章。 */
export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const post = await getPost(slug);
    if (!post || !post.published) notFound();

    // 浏览量在响应发出后再记，避免每次打开文章都要先等一次写库。
    after(async () => {
        try {
            await prisma.post.update({ where: { id: post.id }, data: { views: { increment: 1 } } });
        } catch (error) {
            console.error("记录文章阅读次数失败", post.id, error);
        }
    });

    const [prev, next] = await Promise.all([
        prisma.post.findFirst({
            select: { slug: true, title: true },
            where: { deletedAt: null, published: true, publishedAt: { lt: post.publishedAt } },
            orderBy: { publishedAt: "desc" },
        }),
        prisma.post.findFirst({
            select: { slug: true, title: true },
            where: { deletedAt: null, published: true, publishedAt: { gt: post.publishedAt } },
            orderBy: { publishedAt: "asc" },
        }),
    ]);

    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[340px] grid-lines opacity-45" />

            <article className="shell relative pt-8 pb-16">
                <nav className="flex items-center gap-2 pt-8 text-[12px] text-faint">
                    <Link href="/blog" className="hover:text-brand">
                        博客
                    </Link>
                    <span>/</span>
                    <span className="truncate text-fg">{post.title}</span>
                </nav>

                <header className="mx-auto mt-8 max-w-[780px]">
                    <div className="flex flex-wrap gap-1.5">
                        {parseTags(post.tags).map((t) => (
                            <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`}>
                                <span className="tag hover:!border-brand/40 hover:!text-brand">{t}</span>
                            </Link>
                        ))}
                    </div>

                    <h1 className="mt-5 text-[29px] font-semibold leading-[1.32] tracking-tight text-fg [text-wrap:balance] sm:text-[37px]">
                        {post.title}
                    </h1>

                    <div className="mono mt-5 flex flex-wrap items-center gap-3 text-[11.5px] text-faint">
                        <span>{fmtDate(post.publishedAt)}</span>
                        <span className="h-1 w-1 rounded-full bg-line-2" />
                        <span>{post.readMinutes} 分钟读完</span>
                        <span className="h-1 w-1 rounded-full bg-line-2" />
                        <span>{(post.views + 1).toLocaleString()} 阅读</span>
                    </div>

                    <p className="mt-6 border-l-2 border-brand/50 pl-4 text-[14px] leading-7 text-dim">
                        {post.excerpt}
                    </p>

                    <div className="mt-10 border-t border-line" />
                </header>

                <div
                    className={`mx-auto mt-10 pb-4 ${
                        post.contentFormat === "html" ? "max-w-[980px]" : "max-w-[780px]"
                    }`}
                >
                    <DocumentBody
                        title={post.title}
                        content={post.content}
                        format={post.contentFormat}
                        links={post.links}
                    />
                </div>

                <div className="mx-auto max-w-[780px] pt-10">
                    <div className="card flex flex-wrap items-center gap-4 p-5">
                        <div className="grid h-11 w-11 place-items-center rounded-xl border border-brand/30 bg-brand/10">
                            <span className="mono text-[13px] font-bold text-brand">PW</span>
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-medium text-fg">
                                Packetwright · 独立安全研发
                            </div>
                            <p className="mt-0.5 text-[12px] text-faint">
                                做 NDR / API 安全 / IPS，关注数据面性能与检测工程化。
                            </p>
                        </div>
                        <Link href="/about" className="btn !h-9 !px-4 !text-[12.5px]">
                            关于我
                        </Link>
                    </div>

                    <div className="mt-10 grid gap-3 sm:grid-cols-2">
                        {prev ? (
                            <Link href={`/blog/${prev.slug}`} className="card card-hover group p-5">
                                <div className="mono text-[10px] tracking-[0.14em] text-faint">上一篇</div>
                                <div className="mt-2 flex items-start justify-between gap-3 text-[13.5px] leading-6 text-fg">
                                    <span className="line-clamp-2">{prev.title}</span>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 rotate-180 text-faint transition-transform group-hover:-translate-x-0.5" />
                                </div>
                            </Link>
                        ) : (
                            <div />
                        )}
                        {next ? (
                            <Link
                                href={`/blog/${next.slug}`}
                                className="card card-hover group p-5 sm:text-right"
                            >
                                <div className="mono text-[10px] tracking-[0.14em] text-faint">下一篇</div>
                                <div className="mt-2 flex items-start justify-between gap-3 text-[13.5px] leading-6 text-fg sm:flex-row-reverse">
                                    <span className="line-clamp-2">{next.title}</span>
                                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                                </div>
                            </Link>
                        ) : (
                            <div />
                        )}
                    </div>
                </div>
            </article>
        </div>
    );
}
