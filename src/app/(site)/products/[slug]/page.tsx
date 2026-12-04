import Link from "next/link";
import { notFound } from "next/navigation";
import DocumentBody from "@/components/document-body";
import { routeSlug } from "@/lib/library/pages";
import { prisma } from "@/lib/db";
import { productOverview } from "@/lib/library/product";
export const dynamic = "force-dynamic";

/** 在数据库中过滤产品及手册公开状态，页面和元数据使用同一可见性。 */
async function getProduct(slug: string) {
    return prisma.product.findFirst({
        where: { slug: routeSlug(slug), deletedAt: null, published: true },
        include: {
            docs: {
                select: { id: true, slug: true, title: true, kind: true },
                where: { deletedAt: null, published: true },
                orderBy: { sort: "asc" },
            },
            shots: { orderBy: { sort: "asc" } },
        },
    });
}

/** 返回已公开产品的分享标题。 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
    const p = await getProduct((await params).slug);
    return p ? { title: p.name, description: p.summary } : { title: "产品不存在" };
}

/** 首屏说明使用场景，按已有内容呈现配图、手册与公开入口。 */
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
    const p = await getProduct((await params).slug);
    if (!p) notFound();
    const overview = productOverview(p);
    const { features } = overview;
    return (
        <article className="shell max-w-4xl space-y-9 py-12">
            <header>
                <Link href="/products" className="text-brand">
                    ← 产品介绍
                </Link>
                <p className="mt-7 text-sm text-dim">{overview.category}</p>
                <h1 className="mt-2 text-4xl font-semibold">{p.name}</h1>
                {overview.tagline && <h2 className="mt-5 text-xl">{overview.tagline}</h2>}
                <p className="mt-3 text-lg leading-8 text-dim">{overview.summary}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                    {overview.demo && (
                        <a className="btn" href={overview.demo} target="_blank" rel="noreferrer">
                            在线演示
                        </a>
                    )}
                    {overview.repo && (
                        <a className="btn" href={overview.repo} target="_blank" rel="noreferrer">
                            项目源码
                        </a>
                    )}
                </div>
            </header>
            {p.description && (
                <section id="overview">
                    <DocumentBody
                        title={p.name}
                        format={p.contentFormat}
                        content={p.description}
                        links={p.links}
                    />
                </section>
            )}
            {features.length > 0 && (
                <section id="features">
                    <h2 className="mb-4 text-2xl">能做什么</h2>
                    <dl className="grid gap-4 sm:grid-cols-2">
                        {features.map((f) => (
                            <div className="card p-4" key={f.title}>
                                <dt>{f.title}</dt>
                                <dd className="mt-2 text-dim">{f.desc}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            )}
            {p.shots.length > 0 && (
                <section id="shots">
                    <h2 className="mb-4 text-2xl">产品界面</h2>
                    {p.shots.map((s) => (
                        <figure className="card mb-5 p-4" key={s.id}>
                            <a href={s.imageUrl}>
                                <img className="w-full" src={s.imageUrl} alt={s.title} />
                            </a>
                            <figcaption className="mt-3">
                                {s.title}　{s.caption}
                            </figcaption>
                        </figure>
                    ))}
                </section>
            )}
            {overview.details.length > 0 && (
                <details className="card p-4">
                    <summary>版本与技术资料</summary>
                    <dl className="mt-3 space-y-2">
                        {overview.details.map(([k, v]) => (
                            <div key={k}>
                                <dt className="text-sm text-dim">{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                </details>
            )}
            {p.docs.length > 0 && (
                <section id="docs">
                    <h2 className="mb-4 text-2xl">产品手册</h2>
                    {p.docs.map((d) => (
                        <Link
                            className="card mb-2 block p-4 text-brand"
                            key={d.id}
                            href={"/products/" + p.slug + "/docs/" + d.slug}
                        >
                            {d.title}
                        </Link>
                    ))}
                </section>
            )}
        </article>
    );
}
