import Link from "next/link";
import { notFound } from "next/navigation";
import DocumentBody from "@/components/document-body";
import { ArrowRight, ArrowUpRight, BookIcon, MailIcon } from "@/components/icons";
import { routeSlug } from "@/lib/library/pages";
import { prisma } from "@/lib/db";
import { productOverview } from "@/lib/library/product";
import { accent } from "@/lib/utils";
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

/** 首屏说明使用场景，正文居左、目录与资料居右，窄屏自动堆叠。 */
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
    const p = await getProduct((await params).slug);
    if (!p) notFound();
    const overview = productOverview(p);
    const { features } = overview;
    const a = accent(p.accent);
    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[340px] grid-lines opacity-45" />

            <div className="shell relative py-12">
                <nav className="flex flex-wrap items-center gap-2 text-[12.5px] text-faint">
                    <Link href="/products" className="transition-colors hover:text-brand">
                        产品介绍
                    </Link>
                    <span>/</span>
                    <span className="text-fg">{p.name}</span>
                </nav>

                <header className="mt-8 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span
                            className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px]"
                            style={{ borderColor: a.ring, color: a.text, background: a.glow }}
                        >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.dot }} />
                            {overview.category}
                        </span>
                        {p.version && <span className="tag">{p.version}</span>}
                    </div>
                    <h1 className="display-title mt-5">{p.name}</h1>
                    {overview.tagline && (
                        <p className="mt-4 text-[19px] font-medium leading-8 text-fg/90">{overview.tagline}</p>
                    )}
                    <p className="lead mt-4">{overview.summary}</p>
                    {(overview.demo || overview.repo) && (
                        <div className="mt-7 flex flex-wrap gap-3">
                            {overview.demo && (
                                <a className="btn btn-primary" href={overview.demo} target="_blank" rel="noreferrer">
                                    在线演示
                                    <ArrowUpRight className="h-4 w-4" />
                                </a>
                            )}
                            {overview.repo && (
                                <a className="btn" href={overview.repo} target="_blank" rel="noreferrer">
                                    项目源码
                                    <ArrowUpRight className="h-4 w-4" />
                                </a>
                            )}
                        </div>
                    )}
                </header>

                <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-14">
                    <div className="min-w-0 space-y-14">
                        {p.description && (
                            <section id="overview">
                                <h2 className="section-title mb-5">产品介绍</h2>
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
                                <h2 className="section-title mb-5">能做什么</h2>
                                <dl className="grid gap-4 sm:grid-cols-2">
                                    {features.map((f) => (
                                        <div className="card p-5" key={f.title}>
                                            <dt className="text-[15px] font-medium text-fg">{f.title}</dt>
                                            <dd className="mt-2 text-[13.5px] leading-7 text-dim">{f.desc}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </section>
                        )}

                        {p.shots.length > 0 && (
                            <section id="shots">
                                <h2 className="section-title mb-5">产品界面</h2>
                                <div className="space-y-5">
                                    {p.shots.map((s) => (
                                        <figure className="card overflow-hidden" key={s.id}>
                                            <a href={s.imageUrl} className="block">
                                                <img
                                                    className="w-full"
                                                    src={s.imageUrl}
                                                    alt={s.title}
                                                    loading="lazy"
                                                    decoding="async"
                                                />
                                            </a>
                                            <figcaption className="border-t border-line px-5 py-4">
                                                <span className="block text-[14px] font-medium text-fg">
                                                    {s.title}
                                                </span>
                                                {s.caption && (
                                                    <span className="mt-1 block text-[13px] leading-6 text-dim">
                                                        {s.caption}
                                                    </span>
                                                )}
                                            </figcaption>
                                        </figure>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>

                    <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
                        {p.docs.length > 0 && (
                            <nav className="card card-top p-5" aria-label="产品手册">
                                <div className="flex items-center gap-2">
                                    <BookIcon className="h-4 w-4 text-brand" />
                                    <span className="mono text-[11px] tracking-[0.18em] text-faint">手册目录</span>
                                </div>
                                <ul className="mt-4 space-y-1">
                                    {p.docs.map((d) => (
                                        <li key={d.id}>
                                            <Link
                                                className="group flex items-start justify-between gap-3 rounded-lg px-2.5 py-2 text-[13.5px] leading-6 text-dim transition-colors hover:bg-white/[0.04] hover:text-fg"
                                                href={"/products/" + p.slug + "/docs/" + d.slug}
                                            >
                                                <span className="min-w-0">{d.title}</span>
                                                <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        )}

                        {overview.details.length > 0 && (
                            <div className="card p-5">
                                <div className="mono text-[11px] tracking-[0.18em] text-faint">版本与技术资料</div>
                                <dl className="mt-4 space-y-3">
                                    {overview.details.map(([k, v]) => (
                                        <div key={k}>
                                            <dt className="text-[12px] text-faint">{k}</dt>
                                            <dd className="mt-0.5 text-[13.5px] leading-6 text-fg">{v}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}

                        <div className="card p-5">
                            <div className="mono text-[11px] tracking-[0.18em] text-faint">反馈</div>
                            <p className="mt-3 text-[13px] leading-6 text-dim">
                                文档有误或想补充使用场景？直接发邮件给作者。
                            </p>
                            <Link
                                href="/about#contact"
                                className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-brand transition-opacity hover:opacity-80"
                            >
                                <MailIcon className="h-3.5 w-3.5" />
                                联系作者
                            </Link>
                        </div>
                    </aside>
                </div>
            </div>
        </div>
    );
}
