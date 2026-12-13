import { realpath, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { managedImage, refKey, renderDocument } from "./document";
import { pageLinks, type Transaction } from "./pages";
import { parseFeatures } from "../utils";

/** 一条失效引用的编辑入口与读者看到的链接。 */
type Finding = {
    /** 来源页标题。 */ title: string;
    /** 来源编辑页。 */ editor: string;
    /** 站内目标。 */ target: string;
    /** 页面、章节或图片的具体问题。 */ reason: string;
};

/** 手动检查一次公开内容。读取同一数据库快照，只核对站内页面、章节与文件，不请求外站。 */
export async function checkPublishedLinks(tx: Transaction, origin: string) {
    const visible = { published: true, deletedAt: null };
    const [projects, posts, media] = await Promise.all([
        tx.product.findMany({
            where: visible,
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                contentFormat: true,
                links: true,
                features: true,
                demoUrl: true,
                repoUrl: true,
                shots: { select: { imageUrl: true } },
            },
        }),
        tx.post.findMany({
            where: visible,
            select: { id: true, title: true, slug: true, content: true, contentFormat: true, links: true },
        }),
        tx.media.findMany({ select: { id: true } }),
    ]);
    const mediaIds = new Set(media.map((x) => x.id));
    const destinations = new Map<string, Set<string>>();
    const common = ["main-content"];
    for (const [url, ids] of [
        ["/", ["home-title", "featured-heading", ...(posts.length ? ["notes-heading"] : [])]],
        ["/about", ["contact"]],
        ["/projects", ["result-heading"]],
        ["/blog", ["result-heading"]],
    ] as const)
        destinations.set(url, new Set([...common, ...ids]));
    const refs: (Omit<Finding, "reason"> & { image: boolean; base: string })[] = [];
    for (const row of [...projects, ...posts]) {
        const project = "name" in row;
        const base = (project ? "/projects/" : "/blog/") + row.slug;
        const title = project ? row.name : row.title;
        const editor = "/admin/" + (project ? "products/" : "posts/") + row.id;
        const links = pageLinks(row.links);
        /** 正文、图册和项目信息采用与页面渲染相同的引用表。 */
        function collect(value: string, image: boolean) {
            const target = links[refKey(value)] ?? value;
            refs.push({ title, editor, base, target, image });
            return target;
        }
        const { anchors } = renderDocument(
            project ? row.description : row.content,
            row.contentFormat,
            collect,
            title,
        );
        common.forEach((id) => anchors.add(id));
        if (project) {
            if (row.description) anchors.add("overview");
            if (parseFeatures(row.features).length) anchors.add("features");
            if (row.shots.length) anchors.add("shots");
            for (const shot of row.shots)
                refs.push({ title, editor, base, target: shot.imageUrl, image: true });
            for (const target of [row.demoUrl, row.repoUrl].filter(Boolean))
                refs.push({ title, editor, base, target, image: false });
        }
        destinations.set(base, anchors);
    }
    const findings: Finding[] = [];
    // 仅在草稿中使用的原图虽然存在于媒体库，访客跟随普通链接时也无法打开。
    const visibleImages = new Set(
        refs
            .filter((ref) => ref.image)
            .map((ref) => managedImage(ref.target, origin + ref.base))
            .filter(Boolean),
    );
    const seen = new Set<string>();
    const root = await realpath(resolve("public"));
    const files = new Map<string, boolean>();
    /** 只核实 public 内的普通文件。不存在返回 false，其他文件系统故障由界面报告。 */
    async function exists(path: string) {
        if (!files.has(path)) {
            let result = false;
            try {
                const resolved = await realpath(resolve(root, "." + path));
                result = resolved.startsWith(root + sep) && (await stat(resolved)).isFile();
            } catch (e) {
                if (!["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code || "")) throw e;
            }
            files.set(path, result);
        }
        return files.get(path);
    }
    for (const ref of refs) {
        if (!ref.target || ref.target.startsWith("data:")) continue;
        const key = JSON.stringify([ref.editor, ref.target, ref.image]);
        if (seen.has(key)) continue;
        seen.add(key);
        let reason = "";
        try {
            const url = new URL(ref.target, origin + ref.base);
            if (url.origin !== origin || !["http:", "https:"].includes(url.protocol)) continue;
            const path = decodeURIComponent(url.pathname).replace(/\/$/, "") || "/";
            const hash = decodeURIComponent(url.hash.slice(1));
            const dest = destinations.get(path);
            if (path.startsWith("/media/")) {
                if (!mediaIds.has(path.slice(7))) reason = "图片缺失";
                else if (!visibleImages.has(path.slice(7))) reason = "图片已无公开引用";
            } else if (dest && !ref.image) {
                if (hash && !dest.has(hash)) reason = "章节已改名或不存在";
            } else if (path === "/icon.svg" && !hash) continue;
            else if (!(await exists(path))) reason = ref.image ? "图片缺失" : "页面未公开或目标不存在";
        } catch (e) {
            if (!(e instanceof URIError || e instanceof TypeError)) throw e;
            reason = "地址格式无效";
        }
        if (reason) findings.push({ title: ref.title, editor: ref.editor, target: ref.target, reason });
    }
    return { pages: projects.length + posts.length, findings };
}
