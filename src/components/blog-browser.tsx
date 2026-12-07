"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import { fmtDate } from "@/lib/utils";

type Item = {
    id: string;
    slug: string;
    title: string;
    excerpt: string;
    tags: string[];
    publishedAt: Date | string;
    readMinutes: number;
    views: number;
};

/** 标签筛选在浏览器内完成，切换标签不再重新请求服务器。 */
export default function BlogBrowser({ posts }: { posts: Item[] }) {
    const [currentTag, setCurrentTag] = useState("");

    useEffect(() => {
        const value = new URLSearchParams(window.location.search).get("tag") || "";
        if (value) setCurrentTag(value);
    }, []);

    const tags = [...new Set(posts.flatMap((p) => p.tags))];
    const list = currentTag ? posts.filter((p) => p.tags.includes(currentTag)) : posts;
    const [featured, ...rest] = list;

    function pick(tag: string) {
        setCurrentTag(tag);
        const url = new URL(window.location.href);
        if (tag) url.searchParams.set("tag", tag);
        else url.searchParams.delete("tag");
        window.history.replaceState(null, "", url);
    }

    return (
        <>
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => pick("")}
                    aria-pressed={!currentTag}
                    className={`chip ${!currentTag ? "chip-active" : ""}`}
                >
                    全部
                    <span className="mono text-[11px] opacity-60">{posts.length}</span>
                </button>
                {tags.map((t) => (
                    <button
                        type="button"
                        key={t}
                        onClick={() => pick(t)}
                        aria-pressed={currentTag === t}
                        className={`chip ${currentTag === t ? "chip-active" : ""}`}
                    >
                        {t}
                    </button>
                ))}
            </div>

            <div className="mt-9">
                {featured && (
                    <Link
                        href={`/blog/${featured.slug}`}
                        className="card card-hover group block overflow-hidden p-7 sm:p-9"
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="tag !border-brand/30 !text-brand">最新</span>
                            <span className="mono text-[11.5px] text-faint">
                                {fmtDate(featured.publishedAt)} · {featured.readMinutes} 分钟读完
                            </span>
                        </div>
                        <h2 className="mt-4 max-w-3xl text-[23px] font-semibold leading-snug tracking-tight text-fg transition-colors group-hover:text-brand sm:text-[29px]">
                            {featured.title}
                        </h2>
                        <p className="mt-3 max-w-2xl text-[13.5px] leading-7 text-dim">{featured.excerpt}</p>
                        <div className="mt-5 flex items-center justify-between">
                            <div className="flex flex-wrap gap-1.5">
                                {featured.tags.map((t) => (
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
                            <div className="mono flex flex-wrap items-center gap-2 text-[11px] text-faint">
                                {fmtDate(post.publishedAt)}
                                <span className="h-1 w-1 rounded-full bg-line-2" />
                                {post.readMinutes} 分钟
                                <span className="h-1 w-1 rounded-full bg-line-2" />
                                {post.views.toLocaleString()} 阅读
                            </div>
                            <h3 className="mt-3 text-[16.5px] font-medium leading-snug text-fg transition-colors group-hover:text-brand">
                                {post.title}
                            </h3>
                            <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-6 text-faint">
                                {post.excerpt}
                            </p>
                            <div className="mt-4 flex flex-wrap gap-1.5">
                                {post.tags.map((t) => (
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
        </>
    );
}
