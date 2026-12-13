import { prisma } from "@/lib/db";
import { isAuthed } from "@/lib/auth";
import { serveImage } from "@/lib/library/public-images";
export const dynamic = "force-dynamic";

/** 根据当前会话和数据库快照返回原图、已核实的缓存响应或未找到。 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const authed = await isAuthed();
    return prisma.$transaction((tx) => serveImage(tx, id, request, authed));
}
