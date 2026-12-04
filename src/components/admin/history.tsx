import EditorForm from "./editor-form";
import { prisma } from "@/lib/db";
import type { PageKind } from "@/lib/library/pages";
import { restoreRevision, unpublish } from "@/app/admin/actions";

/** 按页面列出可恢复版本；回退须先查看草稿再发布。 */
export default async function History({
    kind,
    id,
    published,
    version,
}: {
    kind: PageKind;
    id: string;
    published: boolean;
    /** 执行恢复或撤回前核对的页面版本。 */ version: string;
}) {
    const versions = await prisma.revision.findMany({
        where: { kind, pageId: id },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: "desc" },
    });
    return (
        <details className="card p-4">
            <summary>发布与历史版本（{versions.length}）</summary>
            <p className="my-3 text-dim">{published ? "当前已有公开版本" : "当前仅后台可见"}</p>
            {published && (
                <EditorForm save={unpublish} version={version} label="撤回公开页面" className="my-2">
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="id" value={id} />
                    <button className="btn">撤回公开页面</button>
                </EditorForm>
            )}
            {versions.map((v) => (
                <EditorForm
                    save={restoreRevision}
                    version={version}
                    label="恢复历史版本"
                    key={v.id}
                    className="my-2 flex flex-wrap items-center gap-3"
                >
                    <input type="hidden" name="revision" value={v.id} />
                    <time>{v.createdAt.toISOString()}</time>
                    <button className="btn">恢复此版为草稿</button>
                </EditorForm>
            ))}
        </details>
    );
}
