import { refKey, renderDocument } from "@/lib/library/document";
import { pageLinks } from "@/lib/library/pages";

/** 使用已审核的引用表渲染原稿；管理员预览中的站内链接继续进入受保护的预览页。 */
export default function DocumentBody({
    content,
    format,
    links,
    title,
    preview = false,
}: {
    content: string;
    format: string;
    links: string;
    title?: string;
    preview?: boolean;
}) {
    const map = pageLinks(links);
    const body = renderDocument(
        content,
        format,
        (url) => {
            const target = map[refKey(url)] ?? url;
            if (!preview) return target;
            if (target.startsWith("/projects/"))
                return "/admin/preview/products/" + target.slice("/projects/".length);
            return target.startsWith("/blog/") ? "/admin/preview" + target : target;
        },
        title,
    );
    return (
        <div className="md html-doc">
            {body.css && <style>{body.css}</style>}
            <div dangerouslySetInnerHTML={{ __html: body.html }} />
        </div>
    );
}
