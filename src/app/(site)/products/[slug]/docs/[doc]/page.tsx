import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { routeSlug } from "@/lib/library/pages";
import { prisma } from "@/lib/db";
import DocumentBody from "@/components/document-body";
import { accent } from "@/lib/utils";
import { ArrowRight, MailIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

/** 由路由提供的产品和手册固定网址段。 */
type Params = {
    /** 当前产品与手册的路径。 */ params: Promise<{
        /** 产品固定网址段。 */ slug: string;
        /** 在本产品内唯一的手册网址段。 */ doc: string;
    }>;
};

/** 读取公开产品及其中的公开手册，供元数据与正文共用。 */
async function getData(productSegment: string, docSegment: string) {
    const slug = routeSlug(productSegment);
    const docSlug = routeSlug(docSegment);
    const [product, doc] = await Promise.all([
        prisma.product.findUnique({
            where: { slug, published: true, deletedAt: null },
            select: {
                slug: true,
                name: true,
                accent: true,
                version: true,
                docs: {
                    where: { published: true, deletedAt: null },
                    orderBy: { sort: "asc" },
                    select: { id: true, slug: true, title: true },
                },
            },
        }),
        prisma.doc.findFirst({
            where: {
                slug: docSlug,
                published: true,
                deletedAt: null,
                product: { slug, published: true, deletedAt: null },
            },
        }),
    ]);
    if (!product || !doc) return null;
    return { product, doc };
}

/** 从已发布手册生成页面标题，缺失时给出相应提示。 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
    const { slug, doc } = await params;
    const data = await getData(slug, doc);
    if (!data) return { title: "文档不存在" };
    return { title: `${data.doc.title} · ${data.product.name}` };
}

/** 显示手册正文、产品目录及前后篇链接，找不到时返回 404。 */
export default async function DocPage({ params }: Params) {
    const { slug, doc: docSlug } = await params;
    const data = await getData(slug, docSlug);
    if (!data) notFound();

    const { product, doc } = data;
    const a = accent(product.accent);
    const idx = product.docs.findIndex((d) => d.slug === doc.slug);
    const prev = idx > 0 ? product.docs[idx - 1] : null;
    const next = idx < product.docs.length - 1 ? product.docs[idx + 1] : null;

    return (
        <div className="page-backdrop">
            <div className="shell relative pb-16">
            <nav className="flex flex-wrap items-center gap-2 pt-8 text-[12px] text-faint">
                <Link href="/products" className="hover:text-brand">
                    产品
                </Link>
                <span>/</span>
                <Link href={`/products/${product.slug}`} className="hover:text-brand">
                    {product.name}
                </Link>
                <span>/</span>
                <span className="text-fg">{doc.title}</span>
            </nav>

            <div className="grid gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_264px] lg:gap-14">
                {/* 正文 */}
                <article className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 border-b border-line pb-5">
                        <span className="tag">{doc.kind}</span>
                        <span className="mono text-[11px] text-faint">
                            {idx + 1} / {product.docs.length}
                        </span>
                    </div>
                    <h1 className="mt-5 text-[30px] font-semibold tracking-tight text-fg sm:text-[34px]">
                        {doc.title}
                    </h1>
                    <div className="mt-6">
                        <DocumentBody
                            title={doc.title}
                            content={doc.content}
                            format={doc.contentFormat}
                            links={doc.links}
                        />
                    </div>

                    <div className="mt-14 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
                        {prev ? (
                            <Link
                                href={`/products/${product.slug}/docs/${prev.slug}`}
                                className="card card-hover group p-4"
                            >
                                <div className="mono text-[10px] tracking-[0.14em] text-faint">上一篇</div>
                                <div className="mt-1.5 flex items-center justify-between text-[13.5px] text-fg">
                                    {prev.title}
                                    <ArrowRight className="h-4 w-4 rotate-180 text-faint transition-transform group-hover:-translate-x-0.5" />
                                </div>
                            </Link>
                        ) : (
                            <div />
                        )}
                        {next && (
                            <Link
                                href={`/products/${product.slug}/docs/${next.slug}`}
                                className="card card-hover group p-4 sm:text-right"
                            >
                                <div className="mono text-[10px] tracking-[0.14em] text-faint">下一篇</div>
                                <div className="mt-1.5 flex items-center justify-between text-[13.5px] text-fg sm:flex-row-reverse">
                                    {next.title}
                                    <ArrowRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5" />
                                </div>
                            </Link>
                        )}
                    </div>
                </article>
                {/* 侧边文档导航 */}
                <aside className="lg:sticky lg:top-24 lg:self-start">
                    <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-sm" style={{ background: a.text }} />
                        <Link
                            href={`/products/${product.slug}`}
                            className="text-[13px] font-medium text-fg hover:text-brand"
                        >
                            {product.name}
                        </Link>
                        <span className="mono text-[10.5px] text-faint">{product.version}</span>
                    </div>

                    <div className="mono mt-6 text-[10.5px] tracking-[0.16em] text-faint">手册目录</div>
                    <ul className="mt-3 space-y-1 border-l border-line">
                        {product.docs.map((d) => {
                            const active = d.slug === doc.slug;
                            return (
                                <li key={d.id}>
                                    <Link
                                        href={`/products/${product.slug}/docs/${d.slug}`}
                                        className={`-ml-px flex items-center gap-2 border-l-2 py-2 pl-3 text-[13px] transition-colors ${
                                            active
                                                ? "border-brand bg-brand/[0.06] text-fg"
                                                : "border-transparent text-dim hover:border-line-2 hover:text-fg"
                                        }`}
                                    >
                                        <span className="truncate">{d.title}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>

                    <div className="card mt-8 p-4">
                        <div className="mono text-[10px] tracking-[0.14em] text-faint">反馈</div>
                        <p className="mt-2 text-[12px] leading-6 text-dim">
                            文档有误或想补充场景？直接发邮件。
                        </p>
                        <Link
                            href="/about#contact"
                            className="mt-3 flex items-center gap-1.5 text-[12px] text-brand"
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
