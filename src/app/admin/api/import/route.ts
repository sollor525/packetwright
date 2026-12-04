import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { MAX_BUNDLE, PackageFiles, stripWrapper, unpack } from "@/lib/library/archive";
import { commitReviewedBundle, optionsSchema, prepareBundle } from "@/lib/library/bundle";
import { authorize, failure, readBody } from "@/lib/library/http";
import { imageFile, type ImageFile } from "@/lib/library/media";
import { readStage, stagedRemote, stageDir, stageFiles } from "@/lib/library/staging";

export const dynamic = "force-dynamic";
const actionSchema = z.object({
    token: z.string(),
    action: z.enum(["review", "commit"]),
    digest: z.string().optional(),
    options: optionsSchema,
});

/** 接收文档、文件夹或单个归档，在解析前限制总量；浏览器另传原目录以保留同名文件。 */
async function upload(request: Request) {
    const form = await (await readBody(request, MAX_BUNDLE + 4 * 1024 * 1024)).formData();
    const inputs = form.getAll("files").filter((v): v is File => typeof v !== "string");
    const names = form.getAll("paths").map(String);
    if (!inputs.length || inputs.length > 1500) throw new Error("请选择 1 至 1500 个文件。");
    let files = new PackageFiles();
    const archive = inputs.length === 1 && /\.(zip|tar|tar\.gz|tgz)$/i.test(inputs[0].name);
    if (archive) {
        files = await unpack(Buffer.from(await inputs[0].arrayBuffer()), inputs[0].name);
    } else {
        for (const [index, file] of inputs.entries())
            files.add(names[index] || file.name, Buffer.from(await file.arrayBuffer()));
    }
    return Response.json({
        token: await stageFiles(stripWrapper(files, !archive && form.get("folder") === "1")),
    });
}

/** 先出逐篇清单；仅在摘要仍匹配时一次提交全部草稿。失败不会改动公开内容。 */
export async function POST(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        if (request.headers.get("content-type")?.includes("multipart/form-data"))
            return await upload(request);
        const input = actionSchema.parse(await (await readBody(request, 1024 * 1024)).json());
        const files = await readStage(input.token);
        const origin = request.headers.get("origin")!;
        const previewImage =
            input.action === "review"
                ? (id: string) =>
                      "/admin/api/import?token=" + encodeURIComponent(input.token) + "&asset=" + id
                : undefined;
        let prepared = await prepareBundle(files, prisma, input.options, undefined, origin, previewImage);
        let plan = prepared.plan;
        const allowed = new Set(plan.pages.filter((p) => !p.skip).flatMap((p) => [...p.remote]));
        const copies = new Map<string, ImageFile>();
        let remoteBytes = 0;
        for (const url of new Set(input.options.mirrors)) {
            if (!allowed.has(url)) throw new Error("所选外链没有出现在待导入的文档中。");
            const image = await stagedRemote(input.token, url);
            remoteBytes += image.bytes.length;
            if (remoteBytes > MAX_BUNDLE) throw new Error("所选外链图片总量超过 64 MiB。");
            copies.set(url, image);
        }
        if (copies.size) {
            prepared = await prepareBundle(files, prisma, input.options, copies, origin, previewImage);
            plan = prepared.plan;
        }
        if (input.action === "commit") {
            const count = await prisma.$transaction(
                (tx) => commitReviewedBundle(tx, prepared, input.digest),
                { timeout: 90000 },
            );
            return Response.json({ count });
        }
        for (const image of plan.media.values())
            await writeFile(join(stageDir(input.token), image.id), image.bytes, { mode: 0o600 });
        return Response.json(
            {
                digest: plan.digest,
                targets: prepared.targets,
                pages: plan.pages.map((p) => ({
                    path: p.path,
                    title: p.title,
                    role: p.kind,
                    group: p.group,
                    slug: p.slug,
                    skip: p.skip,
                    url: p.url,
                    existing: Boolean(p.existing),
                    warnings: [...p.warnings],
                    remote: [...p.remote],
                    html: p.html,
                })),
            },
            { headers: { "Cache-Control": "no-store" } },
        );
    } catch (error) {
        return failure(error);
    }
}

/** 只向后台预览提供本批次已验证的图片，文件类型和摘要均重新核实。 */
export async function GET(request: Request) {
    const denied = await authorize(request);
    if (denied) return denied;
    try {
        const params = new URL(request.url).searchParams;
        const id = params.get("asset") || "";
        if (!/^[a-f0-9]{64}$/.test(id)) throw new Error("无效图片编号。");
        const bytes = await readFile(join(stageDir(params.get("token") || ""), id)).catch(async (error) => {
            if (error.code !== "ENOENT") throw error;
            const stored = await prisma.media.findUnique({ where: { id }, select: { bytes: true } });
            if (!stored) throw new Error("预览图片不存在，请补齐资料。");
            return Buffer.from(stored.bytes);
        });
        const image = imageFile(id, bytes);
        return new Response(new Uint8Array(image.bytes), {
            headers: {
                "Content-Type": image.mime,
                "Cache-Control": "no-store",
                "Content-Security-Policy": "sandbox; default-src 'none'",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        return failure(error);
    }
}
