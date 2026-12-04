import { randomUUID } from "node:crypto";
import { findPage, type PageKind, type Transaction } from "./pages";

/** 在事务内移入回收站、恢复为草稿或清除已经回收的资料；产品回收期间手册和截图随之隐藏。 */
export async function changeTrash(
    tx: Transaction,
    kind: PageKind,
    id: string,
    action: "remove" | "restore" | "purge",
    expected: string,
) {
    await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
    const row = await findPage(tx, kind, id);
    if (!row || row.editVersion !== expected || !!row.deletedAt !== (action !== "remove"))
        throw new Error("该记录已经变化，请刷新后核对。");
    if (
        "productId" in row &&
        !(await tx.product.findFirst({ where: { id: row.productId, deletedAt: null }, select: { id: true } }))
    )
        throw new Error("请先恢复所属产品。");
    if (action === "purge") {
        if (kind === "product") {
            const docs = await tx.doc.findMany({ where: { productId: id }, select: { id: true } });
            await tx.revision.deleteMany({ where: { kind: "doc", pageId: { in: docs.map((d) => d.id) } } });
        }
        await tx.revision.deleteMany({ where: { kind, pageId: id } });
        if (kind === "product") await tx.product.delete({ where: { id } });
        else if (kind === "doc") await tx.doc.delete({ where: { id } });
        else await tx.post.delete({ where: { id } });
        return;
    }
    const data = {
        deletedAt: action === "remove" ? new Date() : null,
        published: false,
        editVersion: randomUUID(),
    };
    // 撤下前保留完整公开版；若同时存在待审稿，恢复后仍可继续编辑它。
    if (action === "remove" && row.published) {
        const gallery =
            kind === "product"
                ? await tx.screenshot.findMany({ where: { productId: id }, orderBy: { sort: "asc" } })
                : undefined;
        await tx.revision.create({
            data: { kind, pageId: id, snapshot: JSON.stringify({ ...row, draft: undefined, gallery }) },
        });
    }
    if (kind === "product") await tx.product.update({ where: { id }, data });
    else if (kind === "doc") await tx.doc.update({ where: { id }, data });
    else await tx.post.update({ where: { id }, data });
}
