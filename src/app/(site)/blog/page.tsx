import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { fmtDate, parseTags } from "@/lib/utils";
import { ArrowRight } from "@/components/icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "博客",
    description: "产品说明、使用经验与网络安全工程笔记。",
};

/** 按发布日期与所选标签列出公开文章，尚无内容时显示相应提示。 */
export default async function BlogPage({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
    const sp = await searchParams;
    const currentTag = sp.tag || "";

    const all = await prisma.post.findMany({
        where: { deletedAt: null, published: true },
        select: {
            id: true,
            slug: true,
            title: true,
            excerpt: true,
            tags: true,
            publishedAt: true,
            readMinutes: true,
            views: true,
        },
        orderBy: { publishedAt: "desc" },
    });

    const tags = Array.from(new Set(all.flatMap((p) => parseTags(p.tags))));
    const list = currentTag ? all.filter((p) => parseTags(p.tags).includes(currentTag)) : all;
    const [featured, ...rest] = list;

    return (
        <div className="relative">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-64 grid-lines opacity-60" />

            <div className="shell relative pt-16">
                <h1 className="mt-3 text-[34px] font-semibold tracking-tight text-fg sm:text-[42px]">博客</h1>
                <p className="mt-4 max-w-2xl text-[14.5px] leading-8 text-dim">
                    产品说明、使用经验与工程笔记，可以按主题浏览。
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-2">
                    <Link
                        href="/blog"
                        className={`rounded-full border px-4 py-1.5 text-[12.5px] transition-colors ${
                            !currentTag
                                ? "border-brand/40 bg-brand/10 text-brand"
                                : "border-line-2 bg-white/[0.02] text-dim hover:text-fg"
                        }`}
                    >
                        全部 · {all.length}
                    </Link>
                    {tags.map((t) => (
                        <Link
                            key={t}
                            href={`/blog?tag=${encodeURIComponent(t)}`}
                            className={`rounded-full border px-4 py-1.5 text-[12.5px] transition-colors ${
                                currentTag === t
                                    ? "border-brand/40 bg-brand/10 text-brand"
                                    : "border-line-2 bg-white/[0.02] text-dim hover:text-fg"
                            }`}
                        >
                            {t}
                        </Link>
                    ))}
                </div>

                <div className="mt-10 pb-16">
                    {featured && (
                        <Link
                            href={`/blog/${featured.slug}`}
                            className="card card-hover group block overflow-hidden p-7 sm:p-9"
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="tag !border-brand/30 !text-brand">最新</span>
                                <span className="mono text-[11.5px] text-faint">
                                    {fmtDate(featured.publishedAt)} · {featured.readMinutes} min read
                                </span>
                            </div>
                            <h2 className="mt-4 max-w-3xl text-[24px] font-semibold leading-snug tracking-tight text-fg transition-colors group-hover:text-brand sm:text-[30px]">
                                {featured.title}
                            </h2>
                            <p className="mt-3 max-w-2xl text-[14px] leading-7 text-dim">
                                {featured.excerpt}
                            </p>
                            <div className="mt-5 flex items-center justify-between">
                                <div className="flex flex-wrap gap-1.5">
                                    {parseTags(featured.tags).map((t) => (
                                        <span key={t} className="tag">
                                            {t}
                                        </span>
                                    ))}
                                </div>
                                <span className="flex items-center gap-1 text-[13px] text-brand">
                                    阅读全文
                                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                                </span>
                            </div>
                        </Link>
                    )}

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        {rest.map((post) => (
                            <Link
                                key={post.id}
                                href={`/blog/${post.slug}`}
                                className="card card-hover group flex flex-col p-6"
                            >
                                <div className="mono flex items-center gap-2 text-[11px] text-faint">
                                    {fmtDate(post.publishedAt)}
                                    <span className="h-1 w-1 rounded-full bg-line-2" />
                                    {post.readMinutes} min
                                    <span className="h-1 w-1 rounded-full bg-line-2" />
                                    {post.views.toLocaleString()} 阅读
                                </div>
                                <h3 className="mt-3 text-[17px] font-medium leading-snug text-fg transition-colors group-hover:text-brand">
                                    {post.title}
                                </h3>
                                <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-6 text-faint">
                                    {post.excerpt}
                                </p>
                                <div className="mt-4 flex flex-wrap gap-1.5">
                                    {parseTags(post.tags).map((t) => (
                                        <span key={t} className="tag">
                                            {t}
                                        </span>
                                    ))}
                                </div>
                            </Link>
                        ))}
                    </div>

                    {list.length === 0 && (
                        <p className="py-16 text-center text-[13px] text-faint">
                            {currentTag ? "这个标签下还没有文章。" : "暂时还没有公开文章。"}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
