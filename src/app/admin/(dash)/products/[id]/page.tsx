import EditorForm from "@/components/admin/editor-form";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Doc } from "@prisma/client";
import { prisma } from "@/lib/db";
import { draftView, editGallery, type Gallery } from "@/lib/library/pages";
import ProductForm from "@/components/admin/product-form";
import History from "@/components/admin/history";
import { Card, Field, Input, Select, Textarea } from "@/components/admin/ui";
import TrashButton from "@/components/admin/trash-button";
import WithdrawButton from "@/components/admin/withdraw-button";
import { addShot, deleteShot, saveDoc } from "@/app/admin/actions";
export const dynamic = "force-dynamic";

/** 产品所属手册使用独立的草稿、发布和历史；既有网址在再次导入时保持稳定。 */
function DocForm({ productId, current }: { productId: string; current?: Doc }) {
    const d = current && draftView(current);
    return (
        <EditorForm
            save={saveDoc}
            version={d?.editVersion}
            label={d ? d.title + "编辑" : "新建手册"}
            className="my-4 space-y-3"
        >
            <input type="hidden" name="productId" value={productId} />
            {d && <input type="hidden" name="docId" value={d.id} />}
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="标题">
                    <Input name="title" required defaultValue={d?.title} />
                </Field>
                <Field label="固定网址段">
                    <Input name="docSlug" readOnly={!!d} required defaultValue={d?.slug} />
                </Field>
                <Field label="类型">
                    <Input name="kind" defaultValue={d?.kind || "使用手册"} />
                </Field>
                <Field label="排序">
                    <Input name="sort" type="number" defaultValue={d?.sort || 0} />
                </Field>
                <Field label="正文格式">
                    <Select name="contentFormat" defaultValue={d?.contentFormat || "markdown"}>
                        <option value="markdown">Markdown</option>
                        <option value="html">HTML</option>
                    </Select>
                </Field>
            </div>
            <Field label="手册正文">
                <Textarea name="content" rows={10} defaultValue={d?.content} />
            </Field>
            <button className="btn mr-3" type="submit">
                保存手册草稿
            </button>
            <button className="btn btn-primary" name="intent" value="publish">
                发布手册
            </button>
        </EditorForm>
    );
}

/** 上传图片或填写网址，更新说明时允许保留原图。 */
function ShotForm({
    productId,
    shot,
    version,
}: {
    productId: string;
    shot?: Gallery[number];
    version: string;
}) {
    return (
        <EditorForm
            save={addShot}
            version={version}
            label={shot ? "编辑截图" : "新增截图"}
            className="my-4 grid gap-3 sm:grid-cols-2"
        >
            <input type="hidden" name="productId" value={productId} />
            {shot && <input type="hidden" name="shotId" value={shot.id} />}
            <Field label="图片标题">
                <Input name="title" defaultValue={shot?.title} />
            </Field>
            <Field label="看图说明">
                <Input name="caption" defaultValue={shot?.caption} />
            </Field>
            <Field label="选择图片文件">
                <Input name="image" type="file" accept="image/*" />
            </Field>
            <Field label="图片地址">
                <Input name="imageUrl" defaultValue={shot?.imageUrl} />
            </Field>
            <Field label="图片排序">
                <Input name="sort" type="number" defaultValue={shot?.sort ?? 99} />
            </Field>
            <div>
                <button className="btn">保存截图</button>
            </div>
        </EditorForm>
    );
}

/** 同一产品入口管理介绍、手册和截图，并提供已保存草稿的私有预览。 */
export default async function EditProduct({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ saved?: string; error?: string }>;
}) {
    const [{ id }, sp] = await Promise.all([params, searchParams]);
    const product = await prisma.product.findUnique({
        where: { id, deletedAt: null },
        include: {
            docs: { where: { deletedAt: null }, orderBy: { sort: "asc" } },
            shots: { orderBy: { sort: "asc" } },
        },
    });
    if (!product) notFound();
    const draft = draftView(product);
    const shots = editGallery(product, product.shots);
    const preview = "/admin/preview/products/" + product.slug;
    return (
        <div className="space-y-5">
            <Link className="text-brand" href="/admin">
                ← 内容概览
            </Link>
            <div className="flex flex-wrap items-center gap-3">
                <span className={`tag ${product.published ? "!border-brand/40 !text-brand" : ""}`}>
                    {product.published ? "访客可见" : "仅后台可见"}
                </span>
                <h1 className="text-2xl">{draft.name}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Link className="btn" href={preview}>
                    预览产品草稿
                </Link>
                <Link
                    className="btn"
                    href={"/admin/posts/import?product=" + encodeURIComponent(product.slug)}
                >
                    导入介绍或手册
                </Link>
                {product.published && (
                    <WithdrawButton
                        kind="product"
                        id={product.id}
                        version={product.editVersion}
                        title={draft.name}
                        size="md"
                    />
                )}
            </div>
            {sp.saved && <p role="status">已保存。</p>}
            {sp.error && <p role="alert">{sp.error}</p>}
            <ProductForm product={draft} />
            <History
                kind="product"
                id={product.id}
                published={product.published}
                version={product.editVersion}
            />
            <Card id="docs" title="产品手册">
                {product.docs.map((d) => (
                    <details key={d.id} className="my-3 border-b border-line pb-3">
                        <summary>
                            {draftView(d).title} · {d.published ? "已发布" : "草稿"}
                        </summary>
                        <Link className="text-brand" href={preview + "/docs/" + d.slug}>
                            预览手册草稿
                        </Link>
                        <DocForm productId={id} current={d} />
                        <div className="my-3 flex flex-wrap items-center gap-3">
                            {d.published && (
                                <WithdrawButton
                                    kind="doc"
                                    id={d.id}
                                    version={d.editVersion}
                                    title={d.title}
                                />
                            )}
                            <TrashButton kind="doc" id={d.id} version={d.editVersion} />
                        </div>
                        <History kind="doc" id={d.id} published={d.published} version={d.editVersion} />
                    </details>
                ))}
                <details>
                    <summary>新增手册</summary>
                    <DocForm productId={id} />
                </details>
            </Card>
            <Card id="shots" title="产品截图">
                {shots.map((shot) => (
                    <details key={shot.id}>
                        <summary>{shot.title}</summary>
                        <ShotForm version={product.editVersion} productId={id} shot={shot} />
                        <EditorForm
                            save={deleteShot}
                            version={product.editVersion}
                            label="移除该截图"
                            className="my-2"
                        >
                            <input type="hidden" name="shotId" value={shot.id} />
                            <input type="hidden" name="productId" value={id} />
                            <button className="text-red-300">删除截图</button>
                        </EditorForm>
                    </details>
                ))}
                <details>
                    <summary>添加截图</summary>
                    <ShotForm version={product.editVersion} productId={id} />
                </details>
            </Card>
        </div>
    );
}
