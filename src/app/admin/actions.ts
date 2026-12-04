"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth, signOut } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { editGallery, findPage, kinds, writePage, type PageKind } from "@/lib/library/pages";
import { imageFile } from "@/lib/library/media";
import { addIntroductions } from "@/lib/library/templates";
import { changeTrash } from "@/lib/library/trash";
import { MAX_ENTRY } from "@/lib/library/archive";

/** 读取文本控件；缺少控件时使用指定默认值。 */
function str(fd: FormData, key: string, fallback = "") {
    const value = fd.get(key);
    return value === null ? fallback : String(value).trim();
}

/** 从表单提取安全整数，缺项时使用页面默认排序或阅读时长。 */
function integer(fd: FormData, key: string, fallback = 0) {
    const raw = str(fd, key);
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) throw new Error("请输入整数。");
    return value;
}

/** 只允许可在浏览器查看的产品外链或本站绝对路径。 */
function webLink(value: string) {
    if (!value || /^\/(?![/\\])/.test(value) || /^https?:\/\//i.test(value)) return value;
    throw new Error("请输入 HTTP(S) 地址或本站路径。");
}

/** 返回编辑入口，手册在其所属产品的文档区编辑。 */
function editor(kind: PageKind, id: string, group = "") {
    return kind === "post" ? "/admin/posts/" + id : "/admin/products/" + (group || id);
}

/** 将可修正的保存错误交回原表单，避免浏览器丢失尚未提交的输入。 */
function formError(error: unknown) {
    const detail =
        (error as { code?: string })?.code === "P2002"
            ? "这个网址已被使用。"
            : error instanceof Error
              ? error.message
              : "保存失败，请重新核对。";
    return { error: detail.slice(0, 320) };
}

/** 在同一事务归档并保存，向编辑者显示校验或重名原因。 */
async function save(
    kind: PageKind,
    id: string,
    fields: Record<string, unknown>,
    publish: boolean,
    expected: string,
    group = "",
) {
    let destination = editor(kind, id || "new", group);
    try {
        const page = await prisma.$transaction((tx) =>
            writePage(tx, kind, id || null, fields, publish === true, id ? expected : undefined),
        );
        destination = editor(kind, page.id, group);
    } catch (error) {
        return formError(error);
    }
    revalidatePath("/", "layout");
    return { destination: destination + "?saved=1" + (kind === "doc" ? "#docs" : "") };
}

/** 保存产品基本信息与可编辑正文；只有发布操作会替换访客所见版本。 */
export async function saveProduct(publish: boolean, fd: FormData) {
    await requireAuth();
    const features = str(fd, "features")
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => {
            const [title, ...description] = line.split("|");
            return { title: title.trim(), desc: description.join("|").trim() };
        });
    const fields = Object.fromEntries(
        [
            "name",
            "slug",
            "enName",
            "tagline",
            "category",
            "status",
            "version",
            "summary",
            "description",
            "stack",
            "accent",
            "contentFormat",
        ].map((key) => [key, str(fd, key)]),
    );
    return save(
        "product",
        str(fd, "id"),
        {
            ...fields,
            features: JSON.stringify(features),
            featured: fd.has("featured"),
            sort: integer(fd, "sort"),
            demoUrl: webLink(str(fd, "demoUrl")),
            repoUrl: webLink(str(fd, "repoUrl")),
        },
        publish,
        str(fd, "editVersion"),
    );
}

/** 保存指定产品的手册；只接受其原有归属，防止错误表单把文档移往另一产品。 */
export async function saveDoc(publish: boolean, fd: FormData) {
    await requireAuth();
    const productId = str(fd, "productId");
    const id = str(fd, "docId");
    if (id) await prisma.doc.findUniqueOrThrow({ where: { id, productId }, select: { id: true } });
    return save(
        "doc",
        id,
        {
            title: str(fd, "title"),
            slug: str(fd, "docSlug"),
            productId,
            kind: str(fd, "kind", "使用手册"),
            content: str(fd, "content"),
            contentFormat: str(fd, "contentFormat", "markdown"),
            sort: integer(fd, "sort"),
        },
        publish,
        str(fd, "editVersion"),
        productId,
    );
}

/** 保存文章草稿或显式发布，保留阅读量及原始网址。 */
export async function savePost(publish: boolean, fd: FormData) {
    await requireAuth();
    return save(
        "post",
        str(fd, "id"),
        {
            slug: str(fd, "slug"),
            title: str(fd, "title"),
            excerpt: str(fd, "excerpt"),
            content: str(fd, "content"),
            contentFormat: str(fd, "contentFormat", "markdown"),
            tags: str(fd, "tags"),
            readMinutes: integer(fd, "readMinutes", 1),
            publishedAt: str(fd, "publishedAt") || new Date(),
        },
        publish,
        str(fd, "editVersion"),
    );
}

/** 将选定历史版本恢复成待审草稿；已发布页面继续使用原正文。 */
export async function restoreRevision(_publish: boolean, fd: FormData) {
    await requireAuth();
    try {
        const rev = await prisma.revision.findUniqueOrThrow({ where: { id: str(fd, "revision") } });
        const kind = kinds.parse(rev.kind);
        const page = await prisma.$transaction((tx) =>
            writePage(tx, kind, rev.pageId, JSON.parse(rev.snapshot), false, str(fd, "editVersion")),
        );
        revalidatePath("/admin", "layout");
        return { destination: editor(kind, page.id, "productId" in page ? page.productId : "") + "?saved=1" };
    } catch (error) {
        return formError(error);
    }
}

/** 将页面撤回为草稿，留存公开版快照，父产品撤回后其手册也对访客隐藏。 */
export async function unpublish(_publish: boolean, fd: FormData) {
    await requireAuth();
    const kind = kinds.parse(str(fd, "kind"));
    const id = str(fd, "id");
    try {
        const group = await prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
            const page = await findPage(tx, kind, id);
            if (!page || page.deletedAt || page.editVersion !== str(fd, "editVersion"))
                throw new Error("页面已变化，请刷新后核对。");
            if (page.published) {
                const gallery =
                    kind === "product"
                        ? await tx.screenshot.findMany({ where: { productId: id } })
                        : undefined;
                const revision = { ...page, gallery, draft: undefined };
                await tx.revision.create({ data: { kind, pageId: id, snapshot: JSON.stringify(revision) } });
                const update = {
                    where: { id },
                    data: { published: false, editVersion: crypto.randomUUID() },
                };
                if (kind === "product") await tx.product.update(update);
                else if (kind === "doc") await tx.doc.update(update);
                else await tx.post.update(update);
            }
            return "productId" in page ? page.productId : "";
        });
        revalidatePath("/", "layout");
        return { destination: editor(kind, id, group) + "?saved=1" };
    } catch (error) {
        return formError(error);
    }
}

/** 数据移入回收站后可单独恢复。永久清除只接受回收站内经过确认的同一版本。 */
export async function trashAction(fd: FormData) {
    await requireAuth();
    const kind = kinds.parse(str(fd, "kind"));
    const action = str(fd, "operation");
    if (action !== "remove" && action !== "restore" && action !== "purge") throw new Error("回收操作无效。");
    if (action === "purge" && !fd.has("confirmed")) throw new Error("请确认永久删除。");
    let message = "";
    try {
        await prisma.$transaction((tx) =>
            changeTrash(tx, kind, str(fd, "id"), action, str(fd, "editVersion")),
        );
    } catch (e) {
        message = e instanceof Error ? e.message : "回收操作失败。";
    }
    revalidatePath("/", "layout");
    redirect(
        "/admin/maintenance?" +
            (message ? "error=" + encodeURIComponent(message) : "trash=" + action) +
            "#trash",
    );
}

/** 新增或编辑截图，可使用图片文件或原有图片地址；图片和记录一起提交。 */
export async function addShot(_publish: boolean, fd: FormData) {
    await requireAuth();
    try {
        const productId = str(fd, "productId");
        const file = fd.get("image");
        let imageUrl = str(fd, "imageUrl");
        if (file instanceof File && file.size > MAX_ENTRY) throw new Error("图片超过 16 MiB。");
        const image =
            file instanceof File && file.size
                ? imageFile(file.name, Buffer.from(await file.arrayBuffer()))
                : null;
        await prisma.$transaction(async (tx) => {
            if (image) {
                await tx.media.upsert({ where: { id: image.id }, create: image, update: {} });
                imageUrl = "/media/" + image.id;
            }
            if (!imageUrl) throw new Error("请选择图片或填写地址。");
            const owner = await tx.product.findUniqueOrThrow({
                where: { id: productId },
                include: { shots: true },
            });
            const gallery = editGallery(owner, owner.shots);
            const id = str(fd, "shotId");
            const data = {
                id: id || crypto.randomUUID(),
                imageUrl,
                title: str(fd, "title") || "产品界面",
                caption: str(fd, "caption"),
                sort: integer(fd, "sort", 99),
            };
            if (id && !gallery.some((s) => s.id === id)) throw new Error("截图已变更，请刷新编辑页。");
            await writePage(
                tx,
                "product",
                productId,
                { gallery: [...gallery.filter((s) => s.id !== id), data].sort((a, b) => a.sort - b.sort) },
                false,
                str(fd, "editVersion"),
            );
        });
        revalidatePath("/", "layout");
        return { destination: "/admin/products/" + productId + "?saved=1#shots" };
    } catch (error) {
        return formError(error);
    }
}

/** 从指定产品移除截图展示，历史正文仍可使用同一图片。 */
export async function deleteShot(_publish: boolean, fd: FormData) {
    await requireAuth();
    try {
        const productId = str(fd, "productId");
        await prisma.$transaction(async (tx) => {
            const owner = await tx.product.findUniqueOrThrow({
                where: { id: productId },
                include: { shots: true },
            });
            const gallery = editGallery(owner, owner.shots).filter((s) => s.id !== str(fd, "shotId"));
            await writePage(tx, "product", productId, { gallery }, false, str(fd, "editVersion"));
        });
        revalidatePath("/", "layout");
        return { destination: "/admin/products/" + productId + "?saved=1#shots" };
    } catch (error) {
        return formError(error);
    }
}

/** 结束管理会话并返回登录页。 */
export async function logout() {
    await signOut();
    redirect("/admin/login");
}

/** 在已有站点手动补入首批产品草稿，同一网址已存在时保留作者编辑。 */
export async function addProductIntroductions() {
    await requireAuth();
    const added = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('UPDATE "Product" SET sort=sort WHERE 0');
        return addIntroductions(tx);
    });
    revalidatePath("/admin", "layout");
    redirect("/admin/maintenance?added=" + added);
}
