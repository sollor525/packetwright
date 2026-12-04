import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pack, unpack, type PackageFiles } from "./archive";
import { copyRemoteImage, imageFile } from "./media";

const root = join(
    tmpdir(),
    "packetwright-import-" + createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16),
);
const expires = 2 * 3600_000;
/** 令牌仅用于已登录的导入预览，不允许作为路径传入任意目录。 */
export function stageDir(token: string) {
    if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error("无效的预览编号。");
    return join(root, token);
}

/** 写入临时包并回收过期上传；临时内容仅由当前操作系统账号访问。 */
export async function stageFiles(files: PackageFiles) {
    await mkdir(root, { recursive: true, mode: 0o700 });
    for (const entry of await readdir(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
        const dir = stageDir(entry.name);
        const info = await stat(dir).catch((e) => {
            if (e.code !== "ENOENT") throw e;
        });
        if (info && info.mtimeMs < Date.now() - expires) await rm(dir, { recursive: true, force: true });
    }
    const token = randomUUID();
    const dir = stageDir(token);
    await mkdir(dir, { mode: 0o700 });
    await writeFile(join(dir, "input.zip"), pack(files, false), { mode: 0o600 });
    return token;
}

/** 从私有暂存恢复已预览的原始字节，过期后要求重新上传。 */
export async function readStage(token: string) {
    const path = join(stageDir(token), "input.zip");
    const info = await stat(path).catch((err) => {
        if (err.code !== "ENOENT") throw err;
    });
    if (!info || info.mtimeMs < Date.now() - expires) throw new Error("导入预览已过期，请重新选择文件。");
    return unpack(await readFile(path), "input.zip");
}

/** 仅为已勾选的图片取一次公网副本，使预览与提交使用相同字节。 */
export async function stagedRemote(token: string, url: string) {
    const path = join(stageDir(token), "remote-" + createHash("sha256").update(url).digest("hex"));
    try {
        return imageFile(new URL(url).pathname, await readFile(path));
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
    const image = await copyRemoteImage(url);
    await writeFile(path, image.bytes, { mode: 0o600 });
    return image;
}
