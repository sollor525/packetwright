import { documentReferences, managedImage } from "./document";
import { pageLinks, type Transaction } from "./pages";

/** 只认可正在公开的正文或图册中的实际配图；老站遗留的引用表也必须经过正文核对。 */
export async function isPublicImage(tx: Transaction, id: string, origin: string) {
    // 图册直接使用站内编号时，无需解析任何正文就能核对当前公开状态。
    const gallery = await tx.screenshot.findFirst({
        where: { imageUrl: "/media/" + id, product: { published: true, deletedAt: null } },
        select: { id: true },
    });
    if (gallery) return true;
    const links = { contains: id };
    const [products, posts, shots] = await Promise.all([
        tx.product.findMany({
            where: { deletedAt: null, published: true, OR: [{ links }, { description: links }] },
            select: { slug: true, description: true, contentFormat: true, links: true },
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
    if (shots.some((s) => managedImage(s.imageUrl, origin + "/projects/" + s.product.slug) === id))
        return true;
    const pages = [
        ...products.map((p) => ({ ...p, body: p.description, url: "/projects/" + p.slug })),
        ...posts.map((p) => ({ ...p, body: p.content, url: "/blog/" + p.slug })),
    ];
    return pages.some((p) =>
        [...documentReferences(p.body, p.contentFormat, pageLinks(p.links)).images].some(
            (image) => managedImage(image, origin + p.url) === id,
        ),
    );
}

/** 在同一读事务内先检查公开权限，再处理条件请求；旧缓存不能跨越撤回、回收或恢复。 */
export async function serveImage(tx: Transaction, id: string, request: Request, authed: boolean) {
    const missing = () =>
        new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    if (!/^[a-f0-9]{64}$/.test(id)) return missing();
    const etag = `"${id}"`;
    const headers = {
        "Cache-Control": authed ? "private, no-store" : "private, no-cache",
        Vary: "Cookie",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        ETag: etag,
    };

    if (!authed && !(await isPublicImage(tx, id, new URL(process.env.SITE_ORIGIN || request.url).origin)))
        return missing();
    // 缓存命中也要确认原图仍在，但不读取图片字节。
    const tags = request.headers
        .get("if-none-match")
        ?.split(",")
        .map((tag) => tag.trim().replace(/^W\//, ""));
    if (tags?.includes(etag) || tags?.includes("*")) {
        const exists = await tx.media.findUnique({ where: { id }, select: { id: true } });
        return exists ? new Response(null, { status: 304, headers }) : missing();
    }
    const image = await tx.media.findUnique({ where: { id }, select: { mime: true, bytes: true } });
    return image
        ? new Response(image.bytes, {
              headers: {
                  ...headers,
                  "Content-Type": image.mime,
                  "Content-Length": String(image.bytes.length),
              },
          })
        : missing();
}
