import { documentReferences, managedImage } from "./document";
import { pageLinks, type Transaction } from "./pages";

/** 只认可正在公开的正文或图册中的实际配图；老站遗留的引用表也必须经过正文核对。 */
export async function isPublicImage(tx: Transaction, id: string, origin: string) {
    const links = { contains: id };
    const [products, docs, posts, shots] = await Promise.all([
        tx.product.findMany({
            where: { deletedAt: null, published: true, OR: [{ links }, { description: links }] },
            select: { slug: true, description: true, contentFormat: true, links: true },
        }),
        tx.doc.findMany({
            where: {
                deletedAt: null,
                published: true,
                product: { deletedAt: null, published: true },
                OR: [{ links }, { content: links }],
            },
            select: {
                slug: true,
                product: { select: { slug: true } },
                content: true,
                contentFormat: true,
                links: true,
            },
        }),
        tx.post.findMany({
            where: { deletedAt: null, published: true, OR: [{ links }, { content: links }] },
            select: { slug: true, content: true, contentFormat: true, links: true },
        }),
        tx.screenshot.findMany({
            where: { imageUrl: links, product: { deletedAt: null, published: true } },
            select: { imageUrl: true, product: { select: { slug: true } } },
        }),
    ]);
    if (shots.some((s) => managedImage(s.imageUrl, origin + "/products/" + s.product.slug) === id))
        return true;
    const pages = [
        ...products.map((p) => ({ ...p, body: p.description, url: "/products/" + p.slug })),
        ...docs.map((d) => ({
            ...d,
            body: d.content,
            url: "/products/" + d.product.slug + "/docs/" + d.slug,
        })),
        ...posts.map((p) => ({ ...p, body: p.content, url: "/blog/" + p.slug })),
    ];
    return pages.some((p) =>
        [...documentReferences(p.body, p.contentFormat, pageLinks(p.links)).images].some(
            (image) => managedImage(image, origin + p.url) === id,
        ),
    );
}
