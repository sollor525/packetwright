import type { Metadata } from "next";
import Link from "next/link";
import BlogBrowser from "@/components/blog-browser";
import { prisma } from "@/lib/db";
import { parseTags } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "技术笔记",
    description: "网络数据面与安全方向的实测记录、踩坑与线上排查过程。",
};

/** 列出全部公开文章，标签筛选交给浏览器完成；没有文章时给出说明。 */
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
                <h1 className="display-title">技术笔记</h1>
                <p className="lead mt-5">
                    数据面性能、流量分析、检测与响应方向的实测记录，可以按主题浏览。
                </p>

                <div className="mt-9">
                    {posts.length ? (
                        <BlogBrowser posts={posts} />
                    ) : (
                        <div className="card px-6 py-16 text-center">
                            <p className="text-[15px] font-medium text-fg">第一篇文章正在路上</p>
                            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                                笔记还没发布出来。想看已经做出来的东西，可以去项目页。
                            </p>
                            <Link className="btn mt-6" href="/projects">
                                浏览项目
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
