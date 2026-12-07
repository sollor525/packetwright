import { prisma } from "@/lib/db";
import { isAuthed } from "@/lib/auth";
import { publicImageCached } from "@/lib/library/image-access";

export const dynamic = "force-dynamic";

/**
 * 正式页面引用的配图可公开读取；只属于草稿和历史版本的图片要求管理员会话。
 *
 * 图片编号是内容摘要，内容永不改变，因此公开图片可以放心让浏览器长期缓存。
 * 同时返回 ETag，缓存过期后再次请求也只会得到 304，不必重传图片。
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 404 });

    const authed = await isAuthed();
    if (!authed) {
        const origin = new URL(request.url).origin;
        if (!(await publicImageCached(id, origin))) {
            return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
        }
    }

    const etag = `"${id}"`;
    const headers = {
        "Content-Type": "application/octet-stream",
        "Cache-Control": authed
            ? "private, no-store"
            : "public, max-age=604800, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        ETag: etag,
    };

    if (request.headers.get("if-none-match") === etag) {
        return new Response(null, { status: 304, headers });
    }

    const image = await prisma.media.findUnique({ where: { id } });
    if (!image) return new Response(null, { status: 404 });

    return new Response(image.bytes, {
        headers: {
            ...headers,
            "Content-Type": image.mime,
            "Content-Length": String(image.bytes.length),
        },
    });
}
