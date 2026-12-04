import Link from "next/link";
import ProductCard from "@/components/product-card";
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
    const list = params.c ? all.filter((p) => p.category === params.c) : all;
    return (
        <div className="shell space-y-7 py-16">
            <h1 className="text-4xl font-semibold">产品介绍</h1>
            {list.some((p) => p.tagline) && (
                <nav aria-label="按问题找产品" className="card space-y-3 p-5">
                    <h2 className="text-xl">你想解决什么问题？</h2>
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {list
                            .filter((p) => p.tagline)
                            .map((p) => (
                                <li key={p.id}>
                                    <Link className="text-brand" href={"/products/" + p.slug}>
                                        {p.tagline} <span className="text-sm text-dim"> · {p.name}</span>
                                    </Link>
                                </li>
                            ))}
                    </ul>
                </nav>
            )}
            {all.length > 0 && (
                <nav aria-label="产品分类" className="flex flex-wrap gap-3">
                    <Link className="btn" href="/products">
                        全部产品
                    </Link>
                    {[...new Set(all.map((p) => p.category))].map((c) => (
                        <Link className="btn" key={c} href={"/products?c=" + encodeURIComponent(c)}>
                            {c}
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
                <p className="text-dim">暂无已发布的产品介绍。</p>
            )}
        </div>
    );
}
