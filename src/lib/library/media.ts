import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import sanitizeHtml from "sanitize-html";
import { fileName, MAX_ENTRY } from "./archive";

/** 已核实类型的图片；数据库和归档均按摘要引用不可变的字节。 */
export type ImageFile = {
    /** 图片的 SHA-256 摘要。 */ id: string;
    /** 与文件签名匹配的响应类型。 */ mime: string;
    /** 下载时使用的原始文件名。 */ name: string;
    /** 去除 SVG 活动内容后的文件字节。 */ bytes: Buffer<ArrayBuffer>;
};
const svgTags =
    "svg g defs symbol use path rect circle ellipse line polyline polygon text tspan title desc linearGradient radialGradient stop clipPath mask pattern marker image".split(
        " ",
    );

/** 检查图片签名，矢量图只保留绘图标签和本地图形引用。 */
export function imageFile(name: string, input: Buffer): ImageFile {
    if (!input.length || input.length > MAX_ENTRY) throw new Error("图片为空或超过单文件上限：" + name);
    let bytes = Buffer.from(input);
    let mime: string;
    if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") mime = "image/png";
    else if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") mime = "image/jpeg";
    else if (/^GIF8[79]a/.test(bytes.toString("ascii", 0, 6))) mime = "image/gif";
    else if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
        mime = "image/webp";
    else if (bytes.toString("ascii", 4, 8) === "ftyp" && /avif|avis/.test(bytes.toString("ascii", 8, 32)))
        mime = "image/avif";
    else if (/<svg[\s>]/i.test(bytes.toString("utf8", 0, 1024))) {
        mime = "image/svg+xml";
        bytes = Buffer.from(
            sanitizeHtml(bytes.toString("utf8"), {
                allowedTags: svgTags,
                transformTags: {
                    use: (tagName, attribs) => {
                        for (const key of ["href", "xlink:href"])
                            if (attribs[key] && !attribs[key].startsWith("#")) delete attribs[key];
                        return { tagName, attribs };
                    },
                },
                parser: { lowerCaseTags: false, lowerCaseAttributeNames: false },
                allowedAttributes: {
                    use: ["href", "xlink:href"],
                    "*": "xmlns viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform opacity id fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stop-color offset clip-path font-family font-size font-weight text-anchor preserveAspectRatio".split(
                        " ",
                    ),
                },
            }),
        );
    } else throw new Error("无法识别图片格式：" + name);
    return {
        id: createHash("sha256").update(bytes).digest("hex"),
        name: fileName(name).slice(0, 200),
        mime,
        bytes,
    };
}

/** 解析 HTML 或 Markdown 自带的内嵌图片，在解码前后分别校验大小和类型。 */
export function embeddedImage(value: string) {
    const match = /^data:image\/([\w.+-]+)(;base64)?,([\s\S]*)$/i.exec(value);
    if (!match || match[3].length > MAX_ENTRY * 1.5) throw new Error("内嵌图片格式或大小无效。");
    const data = match[2] ? Buffer.from(match[3], "base64") : Buffer.from(decodeURIComponent(match[3]));
    return imageFile("image." + match[1].replace("svg+xml", "svg"), data);
}

/** 只向已核实的公网地址取图；连接固定到本次 DNS 结果，每次跳转重新检查，限制耗时和字节数。 */
export async function copyRemoteImage(address: string, redirects = 0): Promise<ImageFile> {
    const url = new URL(address);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || redirects > 4) {
        throw new Error("只支持公开 HTTP(S) 图片地址。");
    }
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const records = await lookup(host, { all: true });
    if (!records.length || records.some((record) => ipaddr.process(record.address).range() !== "unicast")) {
        throw new Error("图片地址必须指向公网。");
    }
    const selected = records[0];
    const transport = url.protocol === "https:" ? https : http;
    const response = await new Promise<http.IncomingMessage>((ok, fail) => {
        const req = transport.get(
            url,
            {
                family: selected.family,
                agent: false,
                lookup: (_host, options, callback) =>
                    options.all
                        ? callback(null, [selected])
                        : callback(null, selected.address, selected.family),
                signal: AbortSignal.timeout(12_000),
                headers: { Accept: "image/*" },
            },
            ok,
        );
        req.on("error", fail);
    });
    if (
        response.statusCode &&
        response.statusCode >= 300 &&
        response.statusCode < 400 &&
        response.headers.location
    ) {
        response.destroy();
        return copyRemoteImage(new URL(response.headers.location, url).href, redirects + 1);
    }
    if (response.statusCode !== 200) {
        response.destroy();
        throw new Error("图片来源返回 HTTP " + response.statusCode);
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of response) {
        length += chunk.length;
        if (length > MAX_ENTRY) {
            response.destroy();
            throw new Error("远程图片超过单文件上限。");
        }
        chunks.push(Buffer.from(chunk));
    }
    return imageFile(fileName(url.pathname) || "image", Buffer.concat(chunks));
}
