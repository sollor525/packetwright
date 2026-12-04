import { gunzipSync } from "node:zlib";
import { basename, posix } from "node:path";
import { Readable } from "node:stream";
import { extract } from "tar-stream";
import * as yauzl from "yauzl";
import { zipSync } from "fflate";

/** 正文包在内存中展开；同时约束输入、展开总量、文件数和单个文件。 */
export const MAX_BUNDLE = 64 * 1024 * 1024;
export const MAX_ENTRY = 16 * 1024 * 1024;
const MAX_ENTRIES = 1500;

/** 只接受包内相对路径，避免目录穿越和同一文件的多个名字。 */
export function packagePath(raw: string) {
    const path = raw
        .replace(/\\/g, "/")
        .replace(/^(?:\.\/)+/, "")
        .normalize("NFC");
    if (
        !path ||
        path.length > 1024 ||
        /[\x00-\x1f]/.test(path) ||
        path.startsWith("/") ||
        /^[a-z]:/i.test(path) ||
        path.split("/").some((part) => !part || part === ".." || part === ".")
    ) {
        throw new Error("资料包路径无效：" + raw.slice(0, 120));
    }
    return path;
}

/** 流式读取普通文件，超过预算立即中断，错误传给归档调用者。 */
async function bounded(stream: AsyncIterable<unknown>, limit: number) {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of stream) {
        if (!(part instanceof Uint8Array)) throw new Error("归档流返回了无效数据。");
        size += part.length;
        if (size > limit) throw new Error("资料包超过展开大小上限。");
        parts.push(Buffer.from(part));
    }
    return Buffer.concat(parts, size);
}

/** 汇总文件名和实际字节；上传、ZIP 和 TAR 共用同一套容量与重名检查。 */
export class PackageFiles {
    /** 正规化的包内路径及其原始字节，只在处理当前请求时持有。 */
    readonly files = new Map<string, Buffer>();
    /** 已读取文件的实际字节数。 */
    size = 0;

    /** 保留原目录；超限或重复路径会拒绝整个包。 */
    add(raw: string, bytes: Buffer) {
        const name = packagePath(raw);
        if (this.files.has(name)) throw new Error("资料中有重名路径：" + name);
        if (
            this.files.size >= MAX_ENTRIES ||
            bytes.length > MAX_ENTRY ||
            this.size + bytes.length > MAX_BUNDLE
        ) {
            throw new Error("资料限 1500 个文件、单文件 16 MiB、展开后共 64 MiB。");
        }
        this.files.set(name, bytes);
        this.size += bytes.length;
    }
}

/** 顺序校验 ZIP 中央目录与展开流，始终在内存中读取，不落地解压。 */
async function readZip(bytes: Buffer, result: PackageFiles) {
    const zip = await new Promise<yauzl.ZipFile>((ok, fail) =>
        yauzl.fromBuffer(bytes, { lazyEntries: true, strictFileNames: true }, (err, file) =>
            err ? fail(err) : ok(file!),
        ),
    );
    if (zip.entryCount > MAX_ENTRIES) {
        zip.close();
        throw new Error("ZIP 条目过多。");
    }
    await new Promise<void>((ok, fail) => {
        zip.on("error", fail)
            .on("end", ok)
            .on("entry", async (entry: yauzl.Entry) => {
                try {
                    if (((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000)
                        throw new Error("资料包不能包含符号链接。");
                    if (!entry.fileName.endsWith("/")) {
                        const limit = Math.min(MAX_ENTRY, MAX_BUNDLE - result.size);
                        if (entry.uncompressedSize > limit) throw new Error("ZIP 文件展开后过大。");
                        const stream = await new Promise<Readable>((pass, stop) =>
                            zip.openReadStream(entry, (err, reader) => (err ? stop(err) : pass(reader!))),
                        );
                        result.add(entry.fileName, await bounded(stream, limit));
                    }
                    zip.readEntry();
                } catch (error) {
                    zip.close();
                    fail(error);
                }
            });
        zip.readEntry();
    });
}

/** 读取 ZIP、标准 TAR 或 gzip 压缩的 TAR；归档中的链接和设备文件不属于资料。 */
export async function unpack(bytes: Buffer, name: string) {
    if (bytes.length > MAX_BUNDLE + 4 * 1024 * 1024) throw new Error("上传资料过大。");
    const result = new PackageFiles();
    if (/\.zip$/i.test(name)) {
        await readZip(bytes, result);
        return result;
    }
    const tar = /\.(tgz|tar\.gz)$/i.test(name)
        ? gunzipSync(bytes, { maxOutputLength: MAX_BUNDLE + 4 * 1024 * 1024 })
        : bytes;
    const reader = extract();
    reader.end(tar);
    let count = 0;
    for await (const entry of reader) {
        if (++count > MAX_ENTRIES) throw new Error("TAR 条目过多。");
        if (entry.header.type === "directory") {
            entry.resume();
            continue;
        }
        if (entry.header.type !== "file") throw new Error("TAR 只接受普通文件和目录。");
        result.add(entry.header.name, await bounded(entry, Math.min(MAX_ENTRY, MAX_BUNDLE - result.size)));
    }
    return result;
}

/** 生成可直接解压的 ZIP，用同样的资料上限保证导出的包能够重新导入。 */
export function pack(files: PackageFiles, compress = true) {
    return Buffer.from(zipSync(Object.fromEntries(files.files), { level: compress ? 4 : 0 }));
}

/** 去掉导出工具附加的公共外层目录，保持内部相对关系和路径匹配。 */
export function stripWrapper(input: PackageFiles, selectedFolder = false) {
    let entries = [...input.files].filter(
        ([key]) => !key.split("/").some((part) => part.startsWith(".") || part === "__MACOSX"),
    );
    // 目录选择器带入的根名只剥一层，普通压缩包保留作者的原始目录。
    const manifests = entries.filter(([p]) => p.endsWith("/packetwright.json"));
    const first = entries[0]?.[0].split("/")[0] + "/";
    const prefix =
        manifests.length === 1
            ? manifests[0][0].slice(0, -"packetwright.json".length)
            : selectedFolder
              ? first
              : "";
    if (prefix && entries.every(([p]) => p.startsWith(prefix))) {
        entries = entries.map(([p, data]) => [p.slice(prefix.length), data]);
    }
    const output = new PackageFiles();
    for (const [p, data] of entries) output.add(p, data);
    return output;
}

/** 以原文所在目录为基准解析路径，可向上引用同一包中的其他目录。 */
export function resolvePath(from: string, relative: string) {
    return posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(relative))).normalize("NFC");
}

/** 从原路径取可展示的文件名，移除目录部分。 */
export const fileName = (path: string) => basename(path.replace(/\\/g, "/"));
