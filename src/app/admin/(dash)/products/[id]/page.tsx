import EditorForm from "@/components/admin/editor-form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { draftView, editGallery, type Gallery } from "@/lib/library/pages";
import ProductForm from "@/components/admin/product-form";
import History from "@/components/admin/history";
import { Card, Field, Input } from "@/components/admin/ui";
import WithdrawButton from "@/components/admin/withdraw-button";
import { addShot, deleteShot } from "@/app/admin/actions";
export const dynamic = "force-dynamic";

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

/** 同一项目入口管理介绍和截图，并提供已保存草稿的私有预览。 */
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
        include: { shots: { orderBy: { sort: "asc" } } },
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
                    预览项目草稿
                </Link>
                <Link
                    className="btn"
                    href={"/admin/posts/import?product=" + encodeURIComponent(product.slug)}
                >
                    导入介绍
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
            {product.draft && (
                <Link className="btn" href={"/admin/review/product/" + product.id}>
                    核对已保存的草稿
                </Link>
            )}
            <History kind="product" id={product.id} published={product.published} />
            <Card id="shots" title="项目截图">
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
