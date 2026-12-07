import EditorForm from "./editor-form";
import { prisma } from "@/lib/db";
import type { PageKind } from "@/lib/library/pages";
import { restoreRevision } from "@/app/admin/actions";

/** 按页面列出可恢复的历史版本；撤回公开页面的入口在上方按钮处。 */
export default async function History({
    kind,
    id,
    published,
    version,
}: {
    kind: PageKind;
    id: string;
    published: boolean;
    /** 执行恢复前核对的页面版本。 */ version: string;
}) {
    const versions = await prisma.revision.findMany({
        where: { kind, pageId: id },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: "desc" },
    });
    return (
        <details className="card p-4">
            <summary>历史版本（{versions.length}）</summary>
            <p className="my-3 text-dim">
                {published ? "当前版本对访客公开。" : "当前仅后台可见，发布后访客才能阅读。"}
            </p>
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
