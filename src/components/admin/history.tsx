import Link from "next/link";
import { prisma } from "@/lib/db";
import type { PageKind } from "@/lib/library/pages";

/** 按页面列出可恢复的历史版本；撤回公开页面的入口在上方按钮处。 */
export default async function History({
    kind,
    id,
    published,
}: {
    kind: PageKind;
    id: string;
    published: boolean;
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
                <div key={v.id} className="my-2 flex flex-wrap items-center gap-3">
                    <time>{v.createdAt.toISOString()}</time>
                    <Link className="btn" href={"/admin/review/" + kind + "/" + id + "?revision=" + v.id}>
                        对照此版
                    </Link>
                </div>
            ))}
        </details>
    );
}
