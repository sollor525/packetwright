import { realpath, readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { MAX_ENTRY } from "./archive";
import { imageFile, embeddedImage, type ImageFile } from "./media";
import type { Transaction } from "./pages";

/** 只读取 public 内实际存在的普通图片；用于接管旧站手工复制的配图。 */
export async function publicImage(url: string) {
    if (!/^\/(?!\/)/.test(url) || !/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(url.split(/[?#]/)[0]))
        return null;
    const root = await realpath(resolve("public"));
    const path = resolve(root, "." + decodeURIComponent(url.split(/[?#]/)[0]));
    if (!path.startsWith(root + sep)) throw new Error("图片路径超出公开目录。");
    const actual = await realpath(path).catch((error) => {
        if (error.code !== "ENOENT") throw error;
    });
    if (!actual) return null;
    if (!actual.startsWith(root + sep) || (await stat(actual)).size > MAX_ENTRY)
        throw new Error("公开图片路径或大小无效。");
    return imageFile(actual, await readFile(actual));
}

/** 为旧正文的绝对或相对图片地址取站内副本；外部地址保留作者选择。 */
export async function localImage(tx: Transaction, value: string, pageUrl: string): Promise<ImageFile | null> {
    if (value.startsWith("data:image/")) return embeddedImage(value);
    const parsed = new URL(value, "https://packetwright.invalid" + pageUrl);
    if (parsed.origin !== "https://packetwright.invalid") return null;
    if (parsed.pathname.startsWith("/media/")) {
        const found = await tx.media.findUnique({ where: { id: parsed.pathname.slice(7) } });
        if (!found) return null;
        return { ...found, bytes: Buffer.from(found.bytes) };
    }
    return publicImage(parsed.pathname);
}
