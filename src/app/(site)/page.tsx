import Link from "next/link";
import ProductCard from "@/components/product-card";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 首页只展示作者已经发布的产品和文章，首批草稿通过后台单独预览。 */
export default async function HomePage() {
    const [products, posts] = await Promise.all([
        prisma.product.findMany({
            where: { deletedAt: null, published: true, featured: true },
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
        prisma.post.findMany({
            where: { deletedAt: null, published: true },
            select: { id: true, slug: true, title: true, excerpt: true },
            orderBy: { publishedAt: "desc" },
            take: 3,
        }),
    ]);
    return (
        <div className="shell space-y-14 py-16">
            <header className="max-w-3xl">
                <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">网络安全产品介绍</h1>
                <p className="mt-5 text-lg leading-8 text-dim">
                    了解每款产品适合什么场景，能帮你发现什么问题，以及看到结果后可以做什么。
                </p>
            </header>
            <section aria-labelledby="products">
                <div className="mb-5 flex items-center justify-between gap-4">
                    <h2 id="products" className="text-2xl">
                        产品
                    </h2>
                    <Link className="text-brand" href="/products">
                        查看全部产品 →
                    </Link>
                </div>
                {products.length ? (
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        {products.map((p) => (
                            <ProductCard key={p.id} product={p} />
                        ))}
                    </div>
                ) : (
                    <p className="card p-5 text-dim">产品介绍正在整理中。</p>
                )}
            </section>
            {posts.length > 0 && (
                <section>
                    <h2 className="mb-4 text-2xl">近期文章</h2>
                    <div className="grid gap-4 md:grid-cols-3">
                        {posts.map((p) => (
                            <Link className="card card-hover p-5" key={p.id} href={"/blog/" + p.slug}>
                                <h3 className="font-medium">{p.title}</h3>
                                <p className="mt-2 text-sm text-dim">{p.excerpt}</p>
                            </Link>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
