import { isAuthed } from "../auth";

/** 为后台数据接口验证会话与写请求的来源；失败不读取上传数据。 */
export async function authorize(request: Request) {
    if (!(await isAuthed())) return Response.json({ error: "请重新登录后台。" }, { status: 401 });
    if (
        request.method !== "GET" &&
        new URL(request.headers.get("origin") || "http://invalid.local").host !== request.headers.get("host")
    ) {
        return Response.json({ error: "请从本站后台提交操作。" }, { status: 403 });
    }
    return null;
}

/** 在解析表单或 JSON 之前限制真实请求体大小，包含未声明长度的上传。 */
export async function readBody(request: Request, limit: number) {
    if (Number(request.headers.get("content-length") || 0) > limit) throw new Error("上传内容超过大小上限。");
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    const reader = request.body?.getReader();
    if (!reader) throw new Error("请求中没有文件或数据。");
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > limit) {
                await reader.cancel();
                throw new Error("上传内容超过大小上限。");
            }
            parts.push(new Uint8Array(value));
        }
    } finally {
        reader.releaseLock();
    }
    return new Response(new Blob(parts), {
        headers: { "Content-Type": request.headers.get("content-type") || "application/octet-stream" },
    });
}

/** 向作者返回可操作的失败原因，禁止缓存后台响应。 */
export function failure(error: unknown) {
    const message = error instanceof Error ? error.message : "操作失败，请检查输入后重试。";
    return Response.json(
        { error: message.slice(0, 1200) },
        { status: 400, headers: { "Cache-Control": "no-store" } },
    );
}
