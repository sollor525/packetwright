import Link from "next/link";
import ProductCard from "@/components/product-card";
import { ArrowRight } from "@/components/icons";
import { prisma } from "@/lib/db";
export const dynamic = "force-dynamic";
export const metadata = { title: "产品介绍", description: "了解每款网络安全产品的用途和适用场景。" };

/** 仅对已发布产品分组；后台草稿不会进入类别数量和列表。 */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
    const [all, params] = await Promise.all([
        prisma.product.findMany({
            where: { deletedAt: null, published: true },
            select: {
                id: true,
                slug: true,
                name: true,
                category: true,
                accent: true,
                tagline: true,
                summary: true,
                shots: { select: { imageUrl: true, title: true }, orderBy: { sort: "asc" }, take: 1 },
            },
            orderBy: { sort: "asc" },
        }),
        searchParams,
    ]);
    const current = params.c || "";
    const list = current ? all.filter((p) => p.category === current) : all;
    const categories = [...new Set(all.map((p) => p.category))];
    const questions = all.filter((p) => p.tagline);
    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[360px] grid-lines opacity-50" />

            <div className="shell relative space-y-12 pt-14 pb-16">
                <header>
                    <h1 className="display-title">产品介绍</h1>
                    <p className="lead mt-5">
                        每款产品都从它能解决的问题讲起：适合什么场景、能发现什么、看到结果后可以做什么。选好产品后可以在同一页找到配套手册和界面截图。
                    </p>
                </header>

                {questions.length > 0 && (
                    <section aria-labelledby="questions" className="card card-top p-6 sm:p-7">
                        <h2 id="questions" className="section-title">
                            你想解决什么问题？
                        </h2>
                        <p className="mt-2 text-[13.5px] text-dim">按问题直达对应产品，不必先弄清产品名称。</p>
                        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {questions.map((p) => (
                                <li key={p.id}>
                                    <Link
                                        className="group flex items-start justify-between gap-4 rounded-xl border border-line bg-white/[0.02] p-4 transition-colors hover:border-brand/40 hover:bg-brand/[0.04]"
                                        href={"/products/" + p.slug}
                                    >
                                        <span className="min-w-0">
                                            <span className="block text-[14.5px] font-medium leading-6 text-fg transition-colors group-hover:text-brand">
                                                {p.tagline}
                                            </span>
                                            <span className="mt-1 block text-[12.5px] text-faint">{p.name}</span>
                                        </span>
                                        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-faint transition-all group-hover:translate-x-0.5 group-hover:text-brand" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {all.length > 0 && (
                    <nav aria-label="产品分类" className="flex flex-wrap items-center gap-2">
                        <Link className={`chip ${!current ? "chip-active" : ""}`} href="/products">
                            全部
                            <span className="mono text-[11px] opacity-70">{all.length}</span>
                        </Link>
                        {categories.map((c) => (
                            <Link
                                className={`chip ${current === c ? "chip-active" : ""}`}
                                key={c}
                                href={"/products?c=" + encodeURIComponent(c)}
                            >
                                {c}
                                <span className="mono text-[11px] opacity-70">
                                    {all.filter((p) => p.category === c).length}
                                </span>
                            </Link>
                        ))}
                    </nav>
                )}

                {list.length ? (
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        {list.map((p) => (
                            <ProductCard key={p.id} product={p} />
                        ))}
                    </div>
                ) : (
                    <div className="card px-6 py-14 text-center">
                        <p className="text-[15px] font-medium text-fg">
                            {current ? "这个分类下还没有产品" : "暂无已发布的产品介绍"}
                        </p>
                        <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                            {current
                                ? "可以切换到其他分类，或查看全部产品。"
                                : "作者发布产品后，这里会显示产品卡片。"}
                        </p>
                        {current && (
                            <Link className="btn mt-6" href="/products">
                                查看全部产品
                            </Link>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
