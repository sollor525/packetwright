import Link from "next/link";
import { notFound } from "next/navigation";
import DocumentBody from "@/components/document-body";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { productOverview } from "@/lib/library/product";
import { draftView, editGallery, routeSlug } from "@/lib/library/pages";
export const dynamic = "force-dynamic";

/** 管理员按正式网址预览草稿和跨页链接，草稿访问不计入公开文章阅读量。 */
export default async function Preview({ params }: { params: Promise<{ path: string[] }> }) {
    await requireAuth();
    const { path } = await params;
    const [section, slug, docs, docSlug] = path.map(routeSlug);
    const singlePage = path.length === 2 && (section === "products" || section === "blog");
    if (!singlePage && !(path.length === 4 && section === "products" && docs === "docs")) notFound();
    const product =
        section === "products"
            ? await prisma.product.findUnique({
                  where: { slug, deletedAt: null },
                  include: {
                      docs: { where: { deletedAt: null }, orderBy: { sort: "asc" } },
                      shots: { orderBy: { sort: "asc" } },
                  },
              })
            : null;
    const post =
        section === "blog" && path.length === 2
            ? await prisma.post.findUnique({ where: { slug, deletedAt: null } })
            : null;
    const row =
        path.length === 4 && docs === "docs"
            ? product?.docs.find((d) => d.slug === docSlug)
            : path.length === 2
              ? product || post
              : null;
    if (!row) notFound();
    const page = draftView(row);
    const overview = "description" in page ? productOverview(page) : null;
    return (
        <article className="card space-y-5 p-7">
            <p className="text-brand">后台预览 · 仅管理员可见</p>
            <h1 className="text-3xl">{"name" in page ? page.name : page.title}</h1>
            {overview?.tagline && <h2 className="text-xl">{overview.tagline}</h2>}
            {"summary" in page && <p className="text-dim">{page.summary}</p>}
            <DocumentBody
                title={"name" in page ? page.name : page.title}
                format={page.contentFormat}
                links={page.links}
                content={"description" in page ? page.description : page.content}
                preview
            />
            {!!overview?.features.length && (
                <section>
                    <h2>能做什么</h2>
                    <dl>
                        {overview.features.map((f, i) => (
                            <div key={i}>
                                <dt>{f.title}</dt>
                                <dd>{f.desc}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            )}
            {product &&
                path.length === 2 &&
                editGallery(product, product.shots).map((shot) => (
                    <figure key={shot.id}>
                        <img alt={shot.title} src={shot.imageUrl} />
                        <figcaption>{shot.caption}</figcaption>
                    </figure>
                ))}
            {product && path.length === 2 && (
                <nav aria-label="产品手册">
                    {product.docs.map((d) => (
                        <Link
                            className="block text-brand"
                            key={d.id}
                            href={"/admin/preview/products/" + slug + "/docs/" + d.slug}
                        >
                            {draftView(d).title}
                        </Link>
                    ))}
                </nav>
            )}
        </article>
    );
}
