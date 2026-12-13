import Link from "next/link";
import { notFound } from "next/navigation";
import ProjectFigure from "@/components/project-figure";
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
    const [section, slug] = path.map(routeSlug);
    const singlePage = path.length === 2 && (section === "products" || section === "blog");
    if (!singlePage) notFound();
    const product =
        section === "products"
            ? await prisma.product.findUnique({
                  where: { slug, deletedAt: null },
                  include: { shots: { orderBy: { sort: "asc" } } },
              })
            : null;
    const post =
        section === "blog" && path.length === 2
            ? await prisma.post.findUnique({ where: { slug, deletedAt: null } })
            : null;
    const row = path.length === 2 ? product || post : null;
    if (!row) notFound();
    const page = draftView(row);
    const overview = "description" in page ? productOverview(page) : null;
    const gallery = product ? editGallery(product, product.shots) : [];
    return (
        <article className="card space-y-5 p-7">
            <p className="text-brand">后台预览 · 仅管理员可见</p>
            <h1 className="text-3xl">{"name" in page ? page.name : page.title}</h1>
            {overview?.tagline && <h2 className="text-xl">{overview.tagline}</h2>}
            {"summary" in page && <p className="text-dim">{page.summary}</p>}
            {gallery[0] && <ProjectFigure shot={gallery[0]} first />}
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
            {gallery.slice(1).map((shot) => (
                <ProjectFigure key={shot.id} shot={shot} />
            ))}
        </article>
    );
}
