import { z } from "zod";
import { prisma } from "@/lib/db";
import { createBackup, downloadBackup, inspectUpload, restoreBackup } from "@/lib/library/backup";
import { authorize, failure, readBody } from "@/lib/library/http";

export const dynamic = "force-dynamic";

/** 登录后可流式下载已有备份，下载操作不会创建新备份。 */
export async function GET(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        return await downloadBackup(new URL(request.url).searchParams.get("file") || "");
    } catch (error) {
        return failure(error);
    }
}

/** 手动备份、定时设置以及先检查再替换的整站恢复，都须经本站后台提交。 */
export async function POST(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        const step = new URL(request.url).searchParams.get("step");
        if (step === "inspect") return Response.json(await inspectUpload(request.body));
        if (step === "create") return Response.json({ file: await createBackup("manual") });
        const data = await (await readBody(request, 8192)).json();
        if (step === "restore")
            return Response.json({ safety: await restoreBackup(z.string().parse(data.token)) });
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
