import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import ProductCard from "@/components/product-card";
import NoteList from "@/components/note-list";
import { prisma } from "@/lib/db";
import { homeProjects } from "@/lib/library/discovery";

export const dynamic = "force-dynamic";

/** 首页展示最多三个公开项目与三篇最新笔记，目录入口同时显示公开总数。 */
export default async function HomePage() {
    const visible = { published: true, deletedAt: null };
    const [projects, notes, projectCount, noteCount] = await Promise.all([
        homeProjects(prisma),
        prisma.post.findMany({
            where: visible,
            orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
            take: 3,
            select: {
                id: true,
                slug: true,
                title: true,
                publishedAt: true,
                readMinutes: true,
                excerpt: true,
                tags: true,
                views: true,
            },
        }),
        prisma.product.count({ where: visible }),
        prisma.post.count({ where: visible }),
    ]);
    return (
        <div className="editorial-home">
            <section className="home-hero" aria-labelledby="home-title">
                <picture aria-hidden="true">
                    <source media="(max-width: 700px)" srcSet="/images/optical-fibers-small.webp" />
                    <img
                        src="/images/optical-fibers.webp"
                        width={1440}
                        height={960}
                        alt=""
                        fetchPriority="high"
                    />
                </picture>
                <div className="reading-shell hero-inner">
                    <h1 id="home-title">
                        网络与安全，
                        <br />
                        <span>从问题出发。</span>
                    </h1>
                    <p>这里记录我做过的网络与安全项目。先看它们能解决什么问题，再读实际使用和排查的笔记。</p>
                    <div className="hero-actions">
                        <Link href="/projects" className="hero-primary">
                            浏览项目 <ArrowRight className="size-4" />
                        </Link>
                        <Link href="/blog" className="hero-secondary">
                            技术笔记
                        </Link>
                    </div>
                </div>
            </section>

            <div className="reading-shell home-sections">
                <section aria-labelledby="featured-heading">
                    <div className="reading-heading">
                        <h2 id="featured-heading">{projects.hasFeatured ? "精选项目" : "项目一览"}</h2>
                        <Link href="/projects">
                            全部项目{projectCount > 0 && <span>（{projectCount}）</span>}{" "}
                            <ArrowRight className="size-4" />
                        </Link>
                    </div>
                    {projects.rows.length ? (
                        <ul className="entry-list">
                            {projects.rows.map((p) => (
                                <ProductCard key={p.id} product={p} compact />
                            ))}
                        </ul>
                    ) : (
                        <p className="reading-empty">项目介绍整理完成后会在这里发布。</p>
                    )}
                </section>
                {noteCount > 0 && (
                    <section aria-labelledby="notes-heading">
                        <div className="reading-heading">
                            <h2 id="notes-heading">最新笔记</h2>
                            <Link href="/blog">
                                全部笔记<span>（{noteCount}）</span> <ArrowRight className="size-4" />
                            </Link>
                        </div>
                        <NoteList notes={notes} compact />
                    </section>
                )}
            </div>
        </div>
    );
}
