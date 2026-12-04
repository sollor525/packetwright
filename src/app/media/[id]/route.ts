import { prisma } from "@/lib/db";
import { isPublicImage } from "@/lib/library/public-images";
import { isAuthed } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** 正式页面引用的配图可公开读取；只属于草稿和历史版本的图片要求管理员会话。 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 404 });
    if (!(await isAuthed()) && !(await isPublicImage(prisma, id, new URL(request.url).origin))) {
        return new Response(null, { status: 404 });
    }
    const image = await prisma.media.findUnique({ where: { id } });
    if (!image) return new Response(null, { status: 404 });
    return new Response(image.bytes, {
        headers: {
            "Content-Type": image.mime,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        },
    });
}
