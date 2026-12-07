import { randomUUID } from "node:crypto";
import { findPage, type PageKind, type Transaction } from "./pages";

/**
 * 把已发布页面撤回到草稿：先留存公开版快照，再关闭公开状态。
 * 页面内容与固定网址都保留，作者可在后台继续修改后重新发布。
 * 返回所属产品的编号，手册撤回时用于定位编辑入口。
 */
export async function withdrawPage(tx: Transaction, kind: PageKind, id: string, expected: string) {
    // 先取得 SQLite 写锁，版本核对与写入之间不会被另一个窗口插入修改。
    await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
    const page = await findPage(tx, kind, id);
    if (!page || page.deletedAt) throw new Error("页面已被移除，请核对回收站。");
    if (page.editVersion !== expected) throw new Error("页面已变化，请刷新后核对。");
    if (page.published) {
        // 撤下前的公开版另存一份，之后可从这里恢复。
        const gallery =
            kind === "product"
                ? await tx.screenshot.findMany({ where: { productId: id }, orderBy: { sort: "asc" } })
                : undefined;
        await tx.revision.create({
            data: { kind, pageId: id, snapshot: JSON.stringify({ ...page, gallery, draft: undefined }) },
        });
        const data = { published: false, editVersion: randomUUID() };
        if (kind === "product") await tx.product.update({ where: { id }, data });
        else if (kind === "doc") await tx.doc.update({ where: { id }, data });
        else await tx.post.update({ where: { id }, data });
    }
    return "productId" in page ? page.productId : "";
}
