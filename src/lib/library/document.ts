import { createHash } from "node:crypto";
import { load } from "cheerio";
import GithubSlugger from "github-slugger";
import sanitizeHtml from "sanitize-html";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { prepareHtmlDoc } from "../doc-import";

const markdown = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeStringify, { allowDangerousHtml: true });

/** 图片和超链接使用同一套地址转换；返回的新地址适用于公开页面、预览或离线资料。 */
export type ResolveLink = (url: string, image: boolean) => string;

/** 内嵌图片用短摘要作索引，避免在对照表中重复保存原图。 */
export function refKey(url: string) {
    return url.startsWith("data:") ? "data:" + createHash("sha256").update(url).digest("hex") : url;
}

/** 改写样式中的图片地址，保留同一图形内部的引用，并转义写入样式的文件名。 */
export function mapCssUrls(css: string, resolve: (url: string) => string) {
    return css.replace(
        /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi,
        (_, double: string | undefined, single: string | undefined, bare: string) => {
            const raw = (double ?? single ?? bare).trim();
            const target = raw.startsWith("#") ? raw : resolve(raw);
            if (/^[a-z][\w+.-]*:/i.test(target) && !/^(?:https?:|data:image\/)/i.test(target)) return "none";
            return "url(" + JSON.stringify(target).replace(/</g, "\\3c ") + ")";
        },
    );
}

/** 保留排版所需的标签，禁止执行导入的脚本、表单或带事件的属性。 */
const cleanOptions: sanitizeHtml.IOptions = {
    allowedTags: [
        ...sanitizeHtml.defaults.allowedTags,
        "img",
        "figure",
        "figcaption",
        "details",
        "summary",
        "section",
        "article",
        "header",
        "footer",
        "main",
        "mark",
        "del",
        "s",
        "sup",
        "sub",
        "picture",
        "source",
        "input",
    ],
    allowedAttributes: {
        "*": ["id", "class", "title", "lang", "dir", "style"],
        a: ["href", "name"],
        img: ["src", "srcset", "alt", "width", "height", "loading"],
        source: ["srcset", "type", "media"],
        td: ["colspan", "rowspan"],
        th: ["colspan", "rowspan", "scope"],
        ol: ["start"],
        input: ["type", "checked", "disabled"],
    },
    transformTags: {
        input: (_name, attrs) => ({
            tagName: "input",
            attribs: {
                type: "checkbox",
                disabled: "",
                ...(attrs.checked !== undefined ? { checked: "" } : {}),
            },
        }),
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https", "data"], source: ["http", "https", "data"] },
    allowedStyles: {
        "*": {
            color: [/^[#\w(),.% -]+$/],
            "background-color": [/^[#\w(),.% -]+$/],
            "background-image": [
                /^url\(\s*["']?(?!(?:javascript|vbscript|file):|data:(?!image\/))[^\n\r<>]+?["']?\s*\)$/i,
            ],
            "text-align": [/^(left|right|center|justify)$/],
            "font-weight": [/^(bold|normal|[1-9]00)$/],
            "font-style": [/^(italic|normal)$/],
            width: [/^[\d.]+(%|px|em|rem)$/],
        },
    },
};

/** 将原稿渲染成静态正文，同时取得真实章节编号。调用方可在遍历中登记或转换所有引用。 */
export function renderDocument(
    content: string,
    format: string,
    resolve: ResolveLink = (url) => url,
    displayTitle?: string,
) {
    const original = format === "html" ? content : String(markdown.processSync(content));
    const prepared = prepareHtmlDoc(original);
    const $ = load(sanitizeHtml(prepared.html, cleanOptions), {}, false);
    const anchors = new Set<string>();
    const slugger = new GithubSlugger();
    $("[id], a[name]").each((_, el) => {
        const value = $(el).attr("id") || $(el).attr("name");
        if (value) anchors.add(value);
    });
    $("h1,h2,h3,h4,h5,h6").each((_, el) => {
        if ($(el).attr("id")) return;
        let id = slugger.slug($(el).text());
        while (anchors.has(id)) id = slugger.slug($(el).text());
        anchors.add(id);
        $(el).attr("id", id);
    });
    // 页面已显示文档标题时，保留原标题锚点供跨篇跳转，读者只看到一次标题。
    const h1 = $("h1").first();
    if (displayTitle && h1.text().trim() === displayTitle.trim()) {
        h1.replaceWith($("<span></span>").attr("id", h1.attr("id") || ""));
    }
    $("a[href], img[src]").each((_, el) => {
        const image = el.tagName === "img";
        const attr = image ? "src" : "href";
        $(el).attr(attr, resolve($(el).attr(attr)!, image));
    });
    // 响应式图片的每个候选文件独立解析，保留宽度或像素密度描述。
    $("[srcset]").each((_, el) => {
        const values = $(el)
            .attr("srcset")!
            .matchAll(/(data:[^\s]+|[^,\s]+)(?:\s+([\d.]+[wx]))?\s*(?:,|$)/g);
        $(el).attr(
            "srcset",
            Array.from(values, ([, url, size]) => resolve(url, true) + (size ? " " + size : "")).join(", "),
        );
    });
    // 样式表和元素上的背景图都使用与正文图片相同的站内或离线地址。
    const imageUrl = (url: string) => resolve(url, true);
    $("[style]").each((_, el) => {
        $(el).attr("style", mapCssUrls($(el).attr("style")!, imageUrl));
    });
    const css = mapCssUrls(prepared.css, imageUrl).replace(/</g, "\\3c ");
    // 转换后的目标也经过协议白名单校验，来自资料包的引用表不能注入可执行地址。
    return { html: sanitizeHtml($.html(), cleanOptions), css, anchors };
}

/** 提取正文的二级、三级标题，供详情页生成目录；编号与正文渲染结果一致。 */
export function documentOutline(content: string, format: string, displayTitle?: string) {
    if (!content) return [] as { level: number; id: string; text: string }[];
    const $ = load(renderDocument(content, format, undefined, displayTitle).html, {}, false);
    const items: { level: number; id: string; text: string }[] = [];
    $("h2,h3").each((_, el) => {
        const id = $(el).attr("id");
        const text = $(el).text().trim();
        if (id && text) items.push({ level: Number(el.tagName.slice(1)), id, text });
    });
    return items;
}

/** 把处理后的静态正文用于浏览器文档或离线阅读，标题单独转义。 */
export function standalone(title: string, body: ReturnType<typeof renderDocument>) {
    const escaped = title
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    return (
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
        escaped +
        "</title><style>body{max-width:54rem;margin:2rem auto;padding:0 1rem;font:16px/1.7 system-ui;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{overflow:auto}table{border-collapse:collapse}td,th{padding:.4em;border:1px solid #999}" +
        body.css +
        '</style><main class="html-doc"><h1>' +
        escaped +
        "</h1>" +
        body.html +
        "</main></html>"
    );
}

/** 只收集最终正文实际使用的引用，返回保留的转换关系和图片，供发布、备份及导出共用。 */
export function documentReferences(content: string, format: string, map: Record<string, string>) {
    const links: Record<string, string> = Object.create(null);
    const images = new Set<string>();
    renderDocument(content, format, (raw, image) => {
        const key = refKey(raw);
        const target = map[key] ?? raw;
        if (key in map) links[key] = target;
        if (image) images.add(target);
        return target;
    });
    return { links, images };
}

/** 从当前页面的站内图片地址识别内容编号；外部来源和普通静态文件交给各自的读取方式。 */
export function managedImage(value: string, base = "https://packetwright.invalid/") {
    try {
        const url = new URL(value, base);
        if (url.origin !== new URL(base).origin) return null;
        return /^\/media\/([a-f0-9]{64})$/.exec(url.pathname)?.[1] ?? null;
    } catch {
        return null;
    }
}

/** 所有维护入口使用相同的缺图说明，保留页面名称和原始图片位置。 */
export function missingImage(page: string, image: string) {
    return page + " 缺少图片：" + image;
}
