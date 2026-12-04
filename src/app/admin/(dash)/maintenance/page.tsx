import ExportForm from "@/components/admin/export-form";
import TrashButton from "@/components/admin/trash-button";
import { importCatalog } from "@/lib/library/catalog";
import BackupPanel from "@/components/admin/backup-panel";
import { Card } from "@/components/admin/ui";
import { prisma } from "@/lib/db";
import { addProductIntroductions } from "@/app/admin/actions";
import { listBackups } from "@/lib/library/backup";
export const dynamic = "force-dynamic";

/** 显示本机备份及导出选择，产品、手册和文章可分别勾选。 */
export default async function Maintenance({
    searchParams,
}: {
    searchParams: Promise<{ added?: string; trash?: string; error?: string }>;
}) {
    const params = await searchParams;
    const [settings, files, directory, recycledProducts, recycledDocs, recycledPosts] = await Promise.all([
        prisma.backupPolicy.findUnique({ where: { id: 1 } }),
        listBackups(),
        importCatalog(prisma),
        prisma.product.findMany({
            where: { deletedAt: { not: null } },
            select: { id: true, name: true, editVersion: true, _count: { select: { docs: true } } },
        }),
        prisma.doc.findMany({
            where: { deletedAt: { not: null }, product: { deletedAt: null } },
            select: { id: true, title: true, editVersion: true },
        }),
        prisma.post.findMany({
            where: { deletedAt: { not: null } },
            select: { id: true, title: true, editVersion: true },
        }),
    ]);
    const trash = [
        ...recycledProducts.map((p) => ({
            kind: "product" as const,
            id: p.id,
            title: p.name,
            version: p.editVersion,
            docs: p._count.docs,
        })),
        ...recycledDocs.map((p) => ({
            kind: "doc" as const,
            id: p.id,
            title: p.title,
            version: p.editVersion,
            docs: 0,
        })),
        ...recycledPosts.map((p) => ({
            kind: "post" as const,
            id: p.id,
            title: p.title,
            version: p.editVersion,
            docs: 0,
        })),
    ];
    return (
        <div className="space-y-5">
            <h1 className="text-2xl">备份与导出</h1>
            <ExportForm
                items={directory
                    .filter((p) => !p.removed)
                    .map((p) => ({
                        id: p.row.id,
                        kind: p.kind,
                        group: p.group,
                        title: p.title,
                        liveTitle: p.liveTitle,
                        visible: p.visible,
                        hasDraft: p.hasDraft,
                    }))}
            />
            <section id="trash">
                <Card
                    title="回收站"
                    desc="恢复后先进入草稿，可核对后发布。产品的手册、截图和修订会一起保留。"
                >
                    {params.error && <p role="alert">{params.error}</p>}
                    {params.trash && (
                        <p role="status">
                            {
                                {
                                    remove: "已移入回收站。",
                                    restore: "已恢复为草稿。",
                                    purge: "已永久删除。",
                                }[params.trash as "remove" | "restore" | "purge"]
                            }
                        </p>
                    )}
                    {trash.length === 0 ? (
                        <p>回收站为空。</p>
                    ) : (
                        trash.map((p) => (
                            <div key={p.kind + p.id} className="my-2 flex flex-wrap items-center gap-3">
                                <span>
                                    {p.title}
                                    {p.kind === "product" ? "（" + p.docs + " 篇手册）" : ""}
                                </span>
                                <TrashButton {...p} operation="restore" />
                                <TrashButton {...p} operation="purge" />
                            </div>
                        ))
                    )}
                </Card>
            </section>
            <Card title="首批产品草稿" desc="升级已有站点时可补入六款产品中缺少的介绍，已编辑的产品会保留。">
                <form action={addProductIntroductions}>
                    <button className="btn">补入缺少的产品草稿</button>
                </form>
                {params.added !== undefined && <p role="status">已补入 {params.added} 份草稿。</p>}
            </Card>
            <BackupPanel
                files={files}
                settings={{
                    enabled: settings?.enabled ?? false,
                    hours: settings?.hours ?? 24,
                    keep: settings?.keep ?? 7,
                    lastSuccess: settings?.lastSuccess?.toISOString() ?? "",
                    lastError: settings?.lastError ?? "",
                }}
            />
        </div>
    );
}
