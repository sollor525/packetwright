import { installExamples } from "@/app/admin/actions";
import ExportForm from "@/components/admin/export-form";
import TrashButton from "@/components/admin/trash-button";
import { importCatalog } from "@/lib/library/catalog";
import BackupPanel from "@/components/admin/backup-panel";
import { Card } from "@/components/admin/ui";
import { prisma } from "@/lib/db";
import { lastDrill, listBackups } from "@/lib/library/backup";
export const dynamic = "force-dynamic";

/** 显示本机备份及导出选择，项目与文章可分别勾选。 */
export default async function Maintenance({
    searchParams,
}: {
    searchParams: Promise<{ trash?: string; error?: string; examples?: string; exampleError?: string }>;
}) {
    const params = await searchParams;
    const [settings, files, directory, recycledProducts, recycledPosts, drill] = await Promise.all([
        prisma.backupPolicy.findUnique({ where: { id: 1 } }),
        listBackups(),
        importCatalog(prisma),
        prisma.product.findMany({
            where: { deletedAt: { not: null } },
            select: { id: true, name: true, editVersion: true },
        }),
        prisma.post.findMany({
            where: { deletedAt: { not: null } },
            select: { id: true, title: true, editVersion: true },
        }),
        lastDrill(),
    ]);
    const trash = [
        ...recycledProducts.map((p) => ({
            kind: "product" as const,
            id: p.id,
            title: p.name,
            version: p.editVersion,
        })),
        ...recycledPosts.map((p) => ({
            kind: "post" as const,
            id: p.id,
            title: p.title,
            version: p.editVersion,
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
                <Card title="回收站" desc="恢复后先进入草稿，可核对后发布。项目的截图和修订会一起保留。">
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
                                <span>{p.title}</span>
                                <TrashButton {...p} operation="restore" />
                                <TrashButton {...p} operation="purge" />
                            </div>
                        ))
                    )}
                </Card>
            </section>
            <Card
                id="examples"
                title="项目参考稿"
                desc="补入 VPP-IPS、NTA Probe、NDR-NG、VPN Detect、VPP 企业出口安全网关和 NSM 的介绍与读图案例。已有网址的内容会跳过。"
            >
                <form action={installExamples}>
                    <button className="btn">补入缺少的项目草稿</button>
                </form>
                {params.examples !== undefined && (
                    <p role="status">已新增 {params.examples} 份草稿，可在内容概览预览。</p>
                )}
                {params.exampleError && <p role="alert">{params.exampleError}</p>}
            </Card>
            <BackupPanel
                files={files}
                drill={drill}
                mirrored={!!process.env.BACKUP_MIRROR_DIR}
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
