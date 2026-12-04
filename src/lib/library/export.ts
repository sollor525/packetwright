import { localImage } from "./assets";
import { posix } from "node:path";
import { PackageFiles, pack } from "./archive";
import { extension, type Manifest } from "./bundle";
import { catalog } from "./catalog";
import { productOverview } from "./product";
import { documentReferences, missingImage, refKey, renderDocument, standalone } from "./document";
import { draftView, editGallery, pageLinks, type Transaction } from "./pages";

/** 已逐篇核对的导出缺图清单，后台可将完整清单交给作者补齐。 */
export class MissingExportImages extends Error {}

/** 转义离线目录及截图说明中的作者文本。 */
function escapeText(value: string) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 导出所选内容的可读 HTML、原始 Markdown/HTML、引用清单和配图，同一张图只写一次。 */
export async function exportBundle(
    tx: Transaction,
    selected: Set<string>,
    origin: string,
    edition: "published" | "working" = "published",
) {
    const chosen = await catalog(tx, selected);
    if (!chosen.length || chosen.length !== selected.size)
        throw new Error("请选择仍存在的产品、手册或文章。");
    if (edition === "published" && chosen.some((p) => !p.visible))
        throw new Error("所选页面含未公开资料。请改选已发布页面，或显式选择含草稿的交接包。");
    const list = chosen.map((entry) => {
        const row = edition === "working" ? draftView(entry.row) : entry.row;
        return { ...entry, row, title: "name" in row ? row.name : row.title };
    });
    const missing = new Set<string>();
    const files = new PackageFiles();
    const manifest: Manifest = { version: 1, pages: [] };
    const paths = new Map(
        list.map((p) => {
            const prefix = p.kind + "/" + (p.kind === "doc" ? p.group + "/" : "") + p.row.slug;
            return [
                p.url,
                {
                    source: "source/" + prefix + (p.row.contentFormat === "html" ? ".html" : ".md"),
                    read: "read/" + prefix + ".html",
                },
            ];
        }),
    );
    // 既保留可再编辑的原稿，也生成浏览器双击即可阅读的版本。
    for (const entry of list) {
        const row = entry.row;
        const dest = paths.get(entry.url)!;
        const body = "description" in row ? row.description : row.content;
        const links = pageLinks(row.links);
        const references: Record<string, string> = Object.create(null);
        const media = documentReferences(body, row.contentFormat, links).images;
        const shotsFromDb =
            "description" in row
                ? await tx.screenshot.findMany({ where: { productId: row.id }, orderBy: { sort: "asc" } })
                : [];
        const gallery =
            "description" in row && edition === "working" ? editGallery(row, shotsFromDb) : shotsFromDb;
        for (const shot of gallery) media.add(shot.imageUrl);
        const assets = new Map<string, string>();
        const pageAddress = new URL(entry.url, origin);
        for (const value of media) {
            let local = value;
            if (!value.startsWith("data:")) {
                let url: URL;
                try {
                    url = new URL(value, pageAddress);
                } catch {
                    missing.add(missingImage(entry.title + "（" + entry.url + "）", value));
                    continue;
                }
                if (url.origin !== pageAddress.origin) continue;
                local = url.pathname + url.search + url.hash;
            }
            const image = await localImage(tx, local, entry.url);
            if (!image) {
                missing.add(missingImage(entry.title + "（" + entry.url + "）", value));
                continue;
            }
            const file = "media/" + image.id + "." + extension(image.mime);
            if (!files.files.has(file)) files.add(file, image.bytes);
            assets.set(value, file);
        }
        /** 按原网页位置生成包内阅读地址；原稿中的引用同时登记其可再导入的目标。 */
        function readingLink(raw: string, record = true) {
            const key = refKey(raw);
            const value = record ? (links[key] ?? raw) : raw;
            // 以网页原位置解析中文、相对路径和同站完整网址，再换算成离线文件地址。
            let url: URL;
            try {
                url = new URL(value, pageAddress);
            } catch {
                return value;
            }
            const asset = assets.get(value);
            const suffix = url.search + url.hash;
            let path = url.pathname;
            try {
                path = decodeURI(path).normalize("NFC").replace(/\/$/, "");
            } catch {
                return value;
            }
            const target = url.origin === pageAddress.origin ? paths.get(path) : undefined;
            if (asset || target) {
                if (!asset && (value.startsWith("#") || value.startsWith("?"))) return value;
                if (record) references[key] = (asset || target!.source) + suffix;
                return posix.relative(posix.dirname(dest.read), asset || target!.read) + suffix;
            }
            if (url.origin === pageAddress.origin) {
                if (record) references[key] = url.href;
                return url.href;
            }
            if (record && value !== raw) references[key] = value;
            return value;
        }
        const html = renderDocument(body, row.contentFormat, (raw) => readingLink(raw), entry.title);
        const info = "description" in row ? productOverview(row) : null;
        if (info) {
            const intro = [info.category, info.tagline, info.summary]
                .filter(Boolean)
                .map((t) => "<p>" + escapeText(t) + "</p>")
                .join("");
            const links = [
                [info.demo, "在线演示"],
                [info.repo, "项目源码"],
            ]
                .filter(([url]) => url)
                .map(
                    ([url, label]) =>
                        '<a href="' + escapeText(readingLink(url, false)) + '">' + label + "</a>",
                )
                .join(" · ");
            const features = info.features
                .map((f) => "<dt>" + escapeText(f.title) + "</dt><dd>" + escapeText(f.desc) + "</dd>")
                .join("");
            html.html =
                intro +
                (links ? "<p>" + links + "</p>" : "") +
                (body ? '<section id="overview">' + html.html + "</section>" : "") +
                (features
                    ? '<section id="features"><h2>能做什么</h2><dl>' + features + "</dl></section>"
                    : "");
        }
        const shots = gallery.map((s) => ({
            title: s.title,
            caption: s.caption,
            sort: s.sort,
            path: assets.get(s.imageUrl) || s.imageUrl,
        }));
        if (shots.length) html.html += '<section id="shots"><h2>产品界面</h2>';
        for (const shot of shots) {
            const url = shot.path.startsWith("media/")
                ? posix.relative(posix.dirname(dest.read), shot.path)
                : shot.path;
            html.html +=
                '<figure><img alt="' +
                escapeText(shot.title) +
                '" src="' +
                escapeText(url) +
                '"><figcaption>' +
                escapeText([shot.title, shot.caption].filter(Boolean).join("　")) +
                "</figcaption></figure>";
        }
        if (shots.length) html.html += "</section>";
        if (info) {
            if (info.details.length)
                html.html +=
                    "<details><summary>版本与技术资料</summary><dl>" +
                    info.details
                        .map(
                            ([label, text]) =>
                                "<dt>" + escapeText(label) + "</dt><dd>" + escapeText(text) + "</dd>",
                        )
                        .join("") +
                    "</dl></details>";
            const manuals = list
                .filter((p) => p.kind === "doc" && p.group === entry.group)
                .map((p) => {
                    const href = posix.relative(posix.dirname(dest.read), paths.get(p.url)!.read);
                    return '<li><a href="' + escapeText(href) + '">' + escapeText(p.title) + "</a></li>";
                })
                .join("");
            if (manuals)
                html.html += '<section id="docs"><h2>产品手册</h2><ul>' + manuals + "</ul></section>";
        }
        files.add(dest.source, Buffer.from(body));
        files.add(dest.read, Buffer.from(standalone(entry.title, html)));
        const fields = Object.fromEntries(
            Object.entries(row).filter(
                ([k]) =>
                    ![
                        "id",
                        "gallery",
                        "draft",
                        "editVersion",
                        "deletedAt",
                        "published",
                        "description",
                        "content",
                        "links",
                        "sourceFile",
                        "createdAt",
                        "updatedAt",
                        "productId",
                    ].includes(k),
            ),
        );
        manifest.pages.push({
            path: dest.source,
            kind: entry.kind,
            slug: row.slug,
            title: entry.title,
            group: entry.group,
            sourceFile: row.sourceFile,
            fields,
            edition: edition === "working" && (row.draft || !row.published) ? "draft" : "published",
            references,
            shots,
        });
    }
    if (missing.size) throw new MissingExportImages([...missing].join("\n"));
    const index = list
        .map(
            (p) =>
                '<li><a href="' +
                escapeText(paths.get(p.url)!.read) +
                '">' +
                escapeText(p.title) +
                "</a></li>",
        )
        .join("");
    files.add(
        "index.html",
        Buffer.from(standalone("资料目录", { html: "<ul>" + index + "</ul>", css: "", anchors: new Set() })),
    );
    files.add("packetwright.json", Buffer.from(JSON.stringify(manifest, null, 4)));
    return pack(files);
}
