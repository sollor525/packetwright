import type { Metadata } from "next";
import BlogBrowser from "@/components/blog-browser";
import { prisma } from "@/lib/db";
import { parseTags } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "博客",
    description: "产品说明、使用经验与网络安全工程笔记。",
};

/** 列出全部公开文章，标签筛选交给浏览器完成。 */
export default async function BlogPage() {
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
    const posts = all.map((p) => ({ ...p, tags: parseTags(p.tags) }));

    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] grid-lines opacity-55" />

            <div className="shell relative pt-14 pb-16">
                <h1 className="display-title">博客</h1>
                <p className="lead mt-5">产品说明、使用经验与工程笔记，可以按主题浏览。</p>

                <div className="mt-9">
                    <BlogBrowser posts={posts} />
                </div>
            </div>
        </div>
    );
}
