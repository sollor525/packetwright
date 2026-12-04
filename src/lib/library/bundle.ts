import { createHash } from "node:crypto";
import { posix } from "node:path";
import { load } from "cheerio";
import { z } from "zod";
import { parseDocument, slugify } from "../doc-import";
import { MAX_BUNDLE, MAX_ENTRY, packagePath, resolvePath, type PackageFiles } from "./archive";
import { publicImage } from "./assets";
import { catalog, databaseStamp, importCatalog, stamp, type CatalogItem } from "./catalog";
export { catalog } from "./catalog";
import { managedImage, missingImage, mapCssUrls, renderDocument, refKey } from "./document";
import { embeddedImage, imageFile, type ImageFile } from "./media";
import { draftView, kinds, slugField, writePage, type PageKind, type Transaction } from "./pages";

/** 可搬运的内容清单只描述页面、其编辑字段和包内引用，发布状态由目标站管理员决定。 */
export const manifestSchema = z.object({
    version: z.literal(1),
    pages: z
        .array(
            z.object({
                path: z.string(),
                kind: kinds,
                slug: slugField,
                title: z.string(),
                group: z.string().default(""),
                sourceFile: z.string().default(""),
                edition: z.enum(["published", "draft"]).optional(),
                fields: z.record(z.unknown()).default({}),
                references: z.record(z.string()).default({}),
                shots: z
                    .array(
                        z.object({
                            title: z.string(),
                            caption: z.string(),
                            path: z.string(),
                            sort: z.number().int(),
                        }),
                    )
                    .default([]),
            }),
        )
        .max(1500),
});
export type Manifest = z.infer<typeof manifestSchema>;

/** 导入者逐页选择用途、标题和固定网址；默认只创建或更新草稿。 */
export const optionsSchema = z.object({
    product: z.string().default(""),
    pasted: z.boolean().default(false),
    choices: z
        .record(
            z.object({
                target: z.string().optional(),
                role: z.enum(["product", "doc", "post", "skip"]).optional(),
                slug: slugField.optional(),
                title: z.string().min(1).max(240).optional(),
                skip: z.boolean().optional(),
            }),
        )
        .default({}),
    mirrors: z.array(z.string().max(4096)).max(32).default([]),
});
export type ImportOptions = z.infer<typeof optionsSchema>;

/** 计算稳定站内地址。 */
function pageUrl(role: PageKind, group: string, slug: string) {
    if (role === "post") return "/blog/" + slug;
    return "/products/" + group + (role === "doc" ? "/docs/" + slug : "");
}

/** 把随包样式表存入可编辑的 HTML，并将其中的图片换算到正文所在目录。 */
function includeStyles(original: string, path: string, files: PackageFiles, warnings: Set<string>) {
    if (!/<link\b/i.test(original)) return original;
    const $ = load(original);
    const seen = new Set<string>();
    let size = Buffer.byteLength(original);
    $("link[href]").each((_, el) => {
        const node = $(el);
        if (!node.attr("rel")?.toLowerCase().split(/\s+/).includes("stylesheet")) return;
        const href = node.attr("href")!;
        node.removeAttr("href");
        if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) {
            warnings.add("外部样式表未收录：" + href);
            node.remove();
            return;
        }
        const filename = href.split(/[?#]/)[0];
        const cssPath = filename.startsWith("/")
            ? decodeURIComponent(filename.slice(1))
            : resolvePath(path, filename);
        const bytes = files.files.get(cssPath);
        if (!bytes) warnings.add("缺少样式表：" + href);
        const media = node.attr("media") || "";
        const key = cssPath + "\0" + media;
        if (!bytes || seen.has(key)) {
            node.remove();
            return;
        }
        seen.add(key);
        size += bytes.length;
        if (size > MAX_ENTRY) throw new Error("HTML 与引用的样式表合计超过 16 MiB：" + path);
        const css = mapCssUrls(bytes.toString("utf8"), (url) => {
            if (/^(?:[a-z][\w+.-]*:|\/)/i.test(url)) return url;
            const suffixAt = url.search(/[?#]/);
            const name = suffixAt < 0 ? url : url.slice(0, suffixAt);
            const relative = posix.relative(posix.dirname(path), resolvePath(cssPath, name));
            return (
                relative.split("/").map(encodeURIComponent).join("/") +
                (suffixAt < 0 ? "" : url.slice(suffixAt))
            );
        });
        const body = media ? "@media " + media + "{" + css + "}" : css;
        const style = $("<style></style>").text(body.replace(/</g, "\\3c "));
        node.replaceWith(style);
    });
    return $.html();
}

/** 解析、检查并关联整组资料；预览和提交复用本函数，处理过程中不写入数据库。 */
export function planBundle(
    files: PackageFiles,
    current: CatalogItem[],
    opts: ImportOptions,
    copies = new Map<string, ImageFile>(),
    knownImages: ReadonlySet<string> = new Set(),
    origin = "https://packetwright.invalid",
    previewImage?: (id: string) => string,
) {
    const manifestFile = files.files.get("packetwright.json");
    const manifest = manifestFile ? manifestSchema.parse(JSON.parse(manifestFile.toString("utf8"))) : null;
    const paths = manifest
        ? manifest.pages.map((p) => p.path)
        : [...files.files.keys()].filter((p) => /\.(md|markdown|mdx|html?|xhtml|txt)$/i.test(p));
    if (!paths.length || new Set(paths).size !== paths.length)
        throw new Error("资料中需要有路径各不相同的 Markdown 或 HTML 文档。");
    const byUrl = new Map(current.map((c) => [c.url, c]));
    const bySource = new Map<string, CatalogItem | null>();
    for (const entry of current) {
        if (entry.removed || !entry.source) continue;
        const key = entry.group + "\0" + entry.source;
        // 多次独立导入可能产生相同来源名。保留歧义，避免把旧链接指向任意一篇。
        bySource.set(key, bySource.has(key) ? null : entry);
    }
    const claimed = new Set<string>();
    const media = new Map<string, ImageFile>();
    let textBytes = 0;
    const pages = paths.map((path) => {
        const bytes = files.files.get(packagePath(path));
        if (!bytes) throw new Error("清单引用的文档缺失：" + path);
        const original = bytes.toString("utf8");
        const meta = parseDocument(path, original);
        const item = manifest?.pages.find((entry) => entry.path === path);
        const choice = opts.choices[path];
        const role = choice?.role || item?.kind || (opts.product ? "doc" : "post");
        const kind = role === "skip" ? item?.kind || (opts.product ? "doc" : "post") : role;
        const group = kind === "post" ? "" : opts.product || item?.group || "";
        if (kind !== "post" && !group) throw new Error("请先选择文档所属的产品。");
        const override =
            choice?.target && choice.target !== "new"
                ? current.find(
                      (c) => !c.removed && c.url === choice.target && c.kind === kind && c.group === group,
                  )
                : undefined;
        if (choice?.target && choice.target !== "new" && !override)
            throw new Error("指定的更新页面已变化，请重新选择。");
        const guess =
            (opts.pasted
                ? slugify(meta.title)
                : slugify(path.replace(/\.[^./]+$/, "").replace(/\//g, "-"))) || "page";
        let slug = kind === "product" ? group : override?.row.slug || choice?.slug || item?.slug || guess;
        let url = pageUrl(kind, group, slug);
        // 普通资料和粘贴默认新建。只有管理员明确指定目标或资料清单自带固定身份，才更新已有页面。
        if (kind !== "product" && !override && (!item || choice?.target === "new")) {
            const base = slug;
            let number = 2;
            while (claimed.has(url) || byUrl.has(url)) {
                slug = base + "-" + number++;
                url = pageUrl(kind, group, slug);
            }
        }
        slugField.parse(slug);
        const skip = role === "skip" || choice?.skip === true;
        if (!skip && claimed.has(url)) throw new Error("两篇文档选择了同一页面：" + url);
        if (!skip) claimed.add(url);
        const existing = byUrl.get(url);
        if (!skip && existing?.removed) throw new Error("网址在回收站中，请恢复原页面或另选新网址：" + url);
        const source = opts.pasted ? (existing?.source ?? "") : (item?.sourceFile ?? path);
        const title =
            choice?.title || item?.title || (kind === "product" ? existing?.title : undefined) || meta.title;
        const refs: Record<string, string> = Object.create(null);
        const remote = new Set<string>();
        const warnings = new Set<string>(meta.warnings.filter((warning) => !warning.includes("<link>")));
        const content =
            meta.format === "html"
                ? includeStyles(original, path, files, warnings)
                : original.replace(/^(?:\uFEFF)?---\s*\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n/, "");
        const length = Buffer.byteLength(content);
        textBytes += length;
        if (length > MAX_ENTRY || textBytes > MAX_BUNDLE) throw new Error("正文及随包样式超出导入大小上限。");
        return {
            path,
            source,
            meta,
            kind,
            group,
            slug,
            url,
            title,
            skip,
            item,
            existing,
            content,
            imageTargets: new Set<string>(),
            anchors: renderDocument(content, meta.format).anchors,
            refs,
            remote,
            warnings,
            html: "",
        };
    });
    if (
        pages.some(
            (p) =>
                !p.skip &&
                p.kind === "doc" &&
                !current.some((c) => !c.removed && c.url === "/products/" + p.group) &&
                !pages.some((q) => !q.skip && q.kind === "product" && q.group === p.group),
        )
    ) {
        throw new Error("请同时选择所属产品，或选择目标站已有的产品。");
    }

    const packaged = new Map(pages.filter((p) => !p.skip || p.existing).map((p) => [p.path, p]));
    const oldAnchors = new Map<string, Set<string>>();
    const needsBodies = new Set<string>();
    for (const page of pages) {
        if (page.skip) continue;
        const resolve = (raw: string, image: boolean): string => {
            const key = refKey(raw);
            const override = page.item?.references[key];
            let value = override ?? raw;
            let dest = value;
            try {
                // 同站的完整地址也按站内页面和配图核对，重新导入到别处时沿用站内路径。
                if (/^(?:https?:)?\/\//i.test(value)) {
                    const absolute = new URL(value, origin);
                    if (absolute.origin === origin)
                        value = dest = absolute.pathname + absolute.search + absolute.hash;
                }
                if (/^data:image\//i.test(value) && image) {
                    const saved = embeddedImage(value);
                    media.set(saved.id, saved);
                    dest = "/media/" + saved.id;
                } else if (/^(?:https?:)?\/\//i.test(value)) {
                    if (image) {
                        const address = value.startsWith("//") ? "https:" + value : value;
                        page.remote.add(address);
                        const copy = copies.get(address);
                        if (copy) {
                            media.set(copy.id, copy);
                            dest = "/media/" + copy.id;
                        }
                    }
                } else if (!/^[a-z][\w+.-]*:/i.test(value)) {
                    const fragment = value.indexOf("#");
                    const suffix = fragment < 0 ? "" : value.slice(fragment);
                    const beforeHash = fragment < 0 ? value : value.slice(0, fragment);
                    const queryAt = beforeHash.indexOf("?");
                    const query = queryAt < 0 ? "" : beforeHash.slice(queryAt);
                    const pathname = queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt);
                    const path = !pathname
                        ? page.path
                        : pathname.startsWith("/")
                          ? decodeURIComponent(pathname.slice(1))
                          : override
                            ? packagePath(decodeURIComponent(pathname))
                            : resolvePath(page.path, pathname);
                    if (image && files.files.has(path)) {
                        const saved = imageFile(path, files.files.get(path)!);
                        media.set(saved.id, saved);
                        dest = "/media/" + saved.id + suffix;
                    } else {
                        const inPack = packaged.get(path);
                        const canonical = byUrl.get(decodeURI(pathname));
                        const old =
                            canonical && !canonical.removed
                                ? canonical
                                : bySource.get(page.group + "\0" + path);
                        if (inPack || old) {
                            dest = (pathname ? inPack?.url || old!.url : "") + query + suffix;
                            if (suffix.length > 1) {
                                const prior = inPack?.skip ? inPack.existing : old;
                                let anchors = inPack && !inPack.skip ? inPack.anchors : undefined;
                                if (!anchors && prior) {
                                    anchors = prior.anchors || oldAnchors.get(prior.url);
                                    if (!anchors && "contentFormat" in prior.row) {
                                        const row = draftView(prior.row);
                                        anchors = renderDocument(
                                            "description" in row ? row.description : row.content,
                                            row.contentFormat,
                                        ).anchors;
                                        oldAnchors.set(prior.url, anchors);
                                    }
                                    if (!anchors) needsBodies.add(prior.kind + ":" + prior.row.id);
                                }
                                if (!anchors?.has(decodeURIComponent(suffix.slice(1))))
                                    page.warnings.add("找不到章节：" + raw);
                            }
                        } else if (old === null) {
                            page.warnings.add("同一来源有多篇资料，请使用目标页面的固定网址：" + raw);
                        } else if (pathname.startsWith("/media/") || pathname.startsWith("/shots/")) {
                            dest = value;
                        } else if (pathname)
                            page.warnings.add(
                                image ? missingImage(page.title, value) : "找不到页面：" + value,
                            );
                    }
                }
            } catch (error) {
                page.warnings.add(
                    (error instanceof Error ? error.message : "无法读取引用") +
                        "（" +
                        raw.slice(0, 110) +
                        "）",
                );
                dest = image ? "" : value;
            }
            if (image) page.imageTargets.add(dest);
            if (dest !== raw) page.refs[key] = dest;
            // 仅替换预览画面中实际使用的图片。正文、链接文本与最终引用保留原值。
            const previewId = image && previewImage ? managedImage(dest, origin + page.url) : null;
            return previewId && previewImage ? previewImage(previewId) : dest;
        };
        const rendered = renderDocument(page.content, page.meta.format, resolve);
        page.html =
            (rendered.css ? "<style>" + rendered.css + "</style>" : "") +
            '<div class="html-doc">' +
            rendered.html +
            "</div>";
        for (const shot of page.item?.shots || []) {
            if (!files.files.has(shot.path)) {
                page.imageTargets.add(shot.path);
                if (!/^(?:https?:|\/)/i.test(shot.path))
                    page.warnings.add(missingImage(page.title, shot.path));
                continue;
            }
            const saved = imageFile(shot.path, files.files.get(shot.path)!);
            media.set(saved.id, saved);
        }
    }
    for (const page of pages) {
        for (const target of page.imageTargets) {
            const id = managedImage(target, origin + page.url);
            if (id && !media.has(id) && !knownImages.has(id))
                page.warnings.add(missingImage(page.title, target));
        }
    }
    // 确认绑定到实际将写入的内容、目标版本、解析结果和逐页警告。
    const digest = createHash("sha256").update(JSON.stringify(opts));
    for (const p of pages)
        digest.update(
            JSON.stringify([
                p.path,
                p.url,
                p.kind,
                p.title,
                p.skip,
                p.content,
                p.item,
                p.existing?.row.id,
                p.existing?.row.editVersion,
                p.refs,
                [...p.warnings].sort(),
            ]),
        );
    return { pages, media, digest: digest.digest("hex"), needsBodies };
}

/** 在写事务以外核对资料，仅为实际被引用的既有章节读取并解析正文。 */
export async function prepareBundle(
    files: PackageFiles,
    tx: Transaction,
    opts: ImportOptions,
    copies = new Map<string, ImageFile>(),
    origin = "https://packetwright.invalid",
    previewImage?: (id: string) => string,
) {
    const current = await importCatalog(tx);
    const knownImages = new Set((await tx.media.findMany({ select: { id: true } })).map((m) => m.id));
    let plan = planBundle(files, current, opts, copies, knownImages, origin, previewImage);
    if (plan.needsBodies.size) {
        const entries = await catalog(tx, plan.needsBodies);
        for (const entry of entries) {
            const match = current.find((c) => c.url === entry.url);
            if (!match) continue;
            const row = draftView(entry.row);
            match.anchors = renderDocument(
                "description" in row ? row.description : row.content,
                row.contentFormat,
            ).anchors;
        }
        plan = planBundle(files, current, opts, copies, knownImages, origin, previewImage);
    }
    const staticFiles = new Map<string, boolean>();
    for (const page of plan.pages)
        for (const value of page.imageTargets) {
            if (!value.startsWith("/shots/")) continue;
            if (!staticFiles.has(value)) staticFiles.set(value, !!(await publicImage(value)));
            if (!staticFiles.get(value)) page.warnings.add(missingImage(page.title, value));
        }
    if (staticFiles.size)
        plan.digest = createHash("sha256")
            .update(plan.digest)
            .update(JSON.stringify([...staticFiles]))
            .digest("hex");
    const referenced = new Set<string>();
    for (const page of plan.pages)
        for (const image of page.imageTargets) {
            const id = managedImage(image, origin + page.url);
            if (id && !plan.media.has(id)) referenced.add(id);
        }
    const targets = current
        .filter((c) => !c.removed)
        .map((c) => ({ role: c.kind, group: c.group, url: c.url, title: c.title, source: c.source }));
    return {
        plan,
        targets,
        stamp: stamp(current.map((c) => c.row)),
        referenced: [...referenced],
        existingImages: [...referenced].filter((id) => knownImages.has(id)).sort(),
    };
}

/** 锁内只比对轻量版本与所引用图片。任何核对过的结果变化都会拒绝整批写入。 */
export async function commitReviewedBundle(
    tx: Transaction,
    prepared: Awaited<ReturnType<typeof prepareBundle>>,
    digest: string | undefined,
) {
    await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
    const present = prepared.referenced.length
        ? await tx.media.findMany({ where: { id: { in: prepared.referenced } }, select: { id: true } })
        : [];
    if (
        digest !== prepared.plan.digest ||
        prepared.stamp !== (await databaseStamp(tx)) ||
        JSON.stringify(present.map((i) => i.id).sort()) !== JSON.stringify(prepared.existingImages)
    ) {
        throw new Error("清单或关联页面已变更，请重新核对后再保存。");
    }
    return commitBundle(tx, prepared.plan);
}

/** 在调用者的事务中保存本批所有草稿和配图，途中失败会整体回滚。 */
export async function commitBundle(tx: Transaction, plan: ReturnType<typeof planBundle>) {
    for (const image of plan.media.values()) {
        await tx.media.upsert({ where: { id: image.id }, update: {}, create: image });
    }
    const ordered = plan.pages
        .filter((p) => !p.skip)
        .sort((a, b) => Number(b.kind === "product") - Number(a.kind === "product"));
    for (const page of ordered) {
        const base = {
            ...page.item?.fields,
            slug: page.slug,
            contentFormat: page.meta.format,
            sourceFile: page.source,
            links: JSON.stringify(page.refs),
        };
        if (page.kind === "product") {
            const gallery = page.item?.shots.map((shot) => {
                const match = [...plan.media.values()].find(
                    (m) => "media/" + m.id + "." + extension(m.mime) === shot.path,
                );
                return {
                    title: shot.title,
                    caption: shot.caption,
                    sort: shot.sort,
                    imageUrl: match ? "/media/" + match.id : shot.path,
                };
            });
            await writePage(
                tx,
                "product",
                page.existing?.row.id ?? null,
                {
                    ...base,
                    ...(gallery ? { gallery } : {}),
                    name: page.title,
                    description: page.content,
                    summary:
                        page.item?.fields.summary ??
                        (page.existing ? page.existing.summary : page.meta.excerpt),
                },
                false,
            );
        } else if (page.kind === "doc") {
            const owner = await tx.product.findUniqueOrThrow({
                where: { slug: page.group },
                select: { id: true },
            });
            await writePage(
                tx,
                "doc",
                page.existing?.row.id ?? null,
                { ...base, productId: owner.id, title: page.title, content: page.content },
                false,
            );
        } else {
            await writePage(
                tx,
                "post",
                page.existing?.row.id ?? null,
                {
                    ...base,
                    title: page.title,
                    content: page.content,
                    excerpt: page.item?.fields.excerpt ?? page.meta.excerpt,
                    tags: page.item?.fields.tags ?? page.meta.tags.join(", "),
                    readMinutes: page.meta.readMinutes,
                },
                false,
            );
        }
    }
    return ordered.length;
}

/** 以 MIME 决定导出扩展名，使解压后的图片可由普通浏览器打开。 */
export function extension(mime: string) {
    return mime.split("/")[1].replace("svg+xml", "svg").replace("jpeg", "jpg");
}
