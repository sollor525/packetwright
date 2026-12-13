import { z } from "zod";
import { prisma } from "@/lib/db";
import {
    createBackup,
    downloadBackup,
    downloadManuals,
    inspectUpload,
    mirrorBackup,
    rehearseBackup,
    restoreBackup,
} from "@/lib/library/backup";
import { authorize, failure, readBody } from "@/lib/library/http";

export const dynamic = "force-dynamic";

/** 登录后可流式下载已有备份，下载操作不会创建新备份。 */
export async function GET(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        const url = new URL(request.url);
        const token = url.searchParams.get("manuals");
        if (token) {
            const bytes = await downloadManuals(token, new URL(process.env.SITE_ORIGIN || url.origin).origin);
            return new Response(new Uint8Array(bytes), {
                headers: {
                    "Content-Type": "application/zip",
                    "Content-Disposition": 'attachment; filename="legacy-manuals.zip"',
                    "Cache-Control": "private, no-store",
                },
            });
        }
        return await downloadBackup(url.searchParams.get("file") || "");
    } catch (error) {
        return failure(error);
    }
}

/** 手动备份、定时设置以及先检查再替换的整站恢复，都须经本站后台提交。 */
export async function POST(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        const url = new URL(request.url);
        const step = url.searchParams.get("step");
        const origin = new URL(process.env.SITE_ORIGIN || url.origin).origin;
        if (step === "inspect") return Response.json(await inspectUpload(request.body, origin));
        if (step === "create") {
            const file = await createBackup("manual");
            await mirrorBackup(file);
            return Response.json({ file });
        }
        const data = await (await readBody(request, 8192)).json();
        if (step === "drill") {
            return Response.json(
                await rehearseBackup(
                    z.string().parse(data.file),
                    z.enum(["local", "mirror"]).parse(data.location),
                    origin,
                ),
            );
        }
        if (step === "restore")
            return Response.json({
                safety: await restoreBackup(
                    z.string().parse(data.token),
                    data.convertManuals === true,
                    origin,
                ),
            });
        if (step !== "policy") throw new Error("未知的备份操作。");
        const policy = z
            .object({
                enabled: z.boolean(),
                hours: z.number().int().min(1).max(8760),
                keep: z.number().int().min(1).max(365),
            })
            .parse(data);
        const update = { ...policy, nextRun: policy.enabled ? new Date() : null };
        await prisma.backupPolicy.upsert({ where: { id: 1 }, create: { id: 1, ...update }, update });
        return Response.json({ saved: true });
    } catch (error) {
        return failure(error);
    }
}
