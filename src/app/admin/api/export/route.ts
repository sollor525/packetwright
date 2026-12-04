import { prisma } from "@/lib/db";
import { authorize, failure, readBody } from "@/lib/library/http";
import { exportBundle, MissingExportImages } from "@/lib/library/export";

/** 从后台勾选的页面生成可下载 ZIP，在同一数据库快照中读取正文和图片。 */
export async function POST(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        const form = await (await readBody(request, 512 * 1024)).formData();
        const selected = new Set(form.getAll("page").map(String));
        const edition = form.get("edition") || "published";
        if (edition !== "published" && edition !== "working") throw new Error("请选择有效的导出版本。");
        const archive = await prisma.$transaction(
            (tx) => exportBundle(tx, selected, request.headers.get("origin")!, edition),
            { timeout: 90000 },
        );
        return new Response(new Uint8Array(archive), {
            headers: {
                "Content-Type": "application/zip",
                "Content-Disposition": 'attachment; filename="packetwright-content.zip"',
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        if (error instanceof MissingExportImages) {
            return Response.json(
                { error: error.message },
                { status: 422, headers: { "Cache-Control": "no-store" } },
            );
        }
        return failure(error);
    }
}
