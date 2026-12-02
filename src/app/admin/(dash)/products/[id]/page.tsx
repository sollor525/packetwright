import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import ProductForm from "@/components/admin/product-form";
import { Card, Field, Input, Select, Textarea } from "@/components/admin/ui";
import { addShot, deleteDoc, deleteShot, saveDoc } from "@/app/admin/actions";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      docs: { orderBy: { sort: "asc" } },
      shots: { orderBy: { sort: "asc" } },
    },
  });
  if (!product) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
          ← 概览
        </Link>
        <span className="text-[#2a3648]">/</span>
        <h1 className="text-[20px] font-semibold text-fg">{product.name}</h1>
        <span className="tag">/{product.slug}</span>
        <Link
          href={`/products/${product.slug}`}
          target="_blank"
          className="ml-auto text-[12px] text-[#64748b] hover:text-brand"
        >
          前台预览 ↗
        </Link>
      </div>

      {sp?.saved && (
        <div className="rounded-lg border border-[#1e5148] bg-[#0d2b28] px-4 py-2.5 text-[12px] text-brand">
          已保存并刷新前台缓存。
        </div>
      )}
      {sp?.err && (
        <div className="rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-4 py-2.5 text-[12px] text-[#ff8a9b]">
          保存失败：请检查必填项（名称 / slug）。
        </div>
      )}

      <ProductForm product={product} />

      {/* 手册 */}
      <Card
        id="docs"
        title={`手册与文档 · ${product.docs.length}`}
        desc="Markdown 正文，前台在 /products/{slug}/docs/{docSlug} 展示"
      >
        <div className="space-y-3">
          {product.docs.map((doc) => (
            <details key={doc.id} className="group rounded-lg border border-line bg-[#080e19]">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3">
                <span className="mono text-[10px] text-[#42536b]">DOC</span>
                <span className="text-[13px] text-fg">{doc.title}</span>
                <span className="tag">{doc.kind}</span>
                <span className="mono ml-auto text-[10.5px] text-[#42536b]">
                  /{doc.slug} · {doc.content.length} 字符
                </span>
              </summary>

              <div className="border-t border-line p-4">
                <form action={saveDoc} className="space-y-3">
                  <input type="hidden" name="docId" value={doc.id} />
                  <input type="hidden" name="productId" value={product.id} />
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Field label="标题">
                      <Input name="title" defaultValue={doc.title} required />
                    </Field>
                    <Field label="类型">
                      <Select name="kind" defaultValue={doc.kind}>
                        <option>快速开始</option>
                        <option>使用手册</option>
                        <option>部署手册</option>
                        <option>配置参考</option>
                        <option>API 参考</option>
                      </Select>
                    </Field>
                    <Field label="URL slug">
                      <Input name="docSlug" defaultValue={doc.slug} required />
                    </Field>
                    <Field label="排序">
                      <Input type="number" name="sort" defaultValue={doc.sort} />
                    </Field>
                  </div>
                  <Field label="正文 (Markdown)">
                    <Textarea
                      name="content"
                      rows={14}
                      defaultValue={doc.content}
                      className="mono !text-[12px]"
                    />
                  </Field>
                  <button type="submit" className="btn btn-primary !h-9 !px-4 !text-[12px]">
                    保存此文档
                  </button>
                </form>

                <form action={deleteDoc} className="mt-3 border-t border-line pt-3">
                  <input type="hidden" name="docId" value={doc.id} />
                  <input type="hidden" name="productId" value={product.id} />
                  <button
                    type="submit"
                    className="text-[11.5px] text-[#ff8a9b] hover:underline"
                  >
                    删除这篇文档
                  </button>
                </form>
              </div>
            </details>
          ))}

          <details className="rounded-lg border border-dashed border-line-2 bg-[#080e19]">
            <summary className="cursor-pointer list-none px-4 py-3 text-[12.5px] text-brand">
              + 新增文档
            </summary>
            <form action={saveDoc} className="space-y-3 border-t border-line p-4">
              <input type="hidden" name="productId" value={product.id} />
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="标题">
                  <Input name="title" placeholder="快速开始" required />
                </Field>
                <Field label="类型">
                  <Select name="kind" defaultValue="快速开始">
                    <option>快速开始</option>
                    <option>使用手册</option>
                    <option>部署手册</option>
                    <option>配置参考</option>
                    <option>API 参考</option>
                  </Select>
                </Field>
                <Field label="URL slug">
                  <Input name="docSlug" placeholder="quickstart" required />
                </Field>
                <Field label="排序">
                  <Input type="number" name="sort" defaultValue={product.docs.length + 1} />
                </Field>
              </div>
              <Field label="正文 (Markdown)">
                <Textarea name="content" rows={10} className="mono !text-[12px]" placeholder={"## 安装\n\n```bash\n..."} />
              </Field>
              <button type="submit" className="btn btn-primary !h-9 !px-4 !text-[12px]">
                创建文档
              </button>
            </form>
          </details>
        </div>
      </Card>

      {/* 截图 */}
      <Card
        id="shots"
        title={`界面截图 · ${product.shots.length}`}
        desc="支持本地路径（/shots/xx.svg）或外链 URL"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {product.shots.map((shot) => (
            <div key={shot.id} className="overflow-hidden rounded-lg border border-line bg-[#080e19]">
              <img src={shot.imageUrl} alt={shot.title} className="aspect-[16/10] w-full object-cover object-top" />
              <div className="flex items-start gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] text-fg">{shot.title}</div>
                  <div className="mono mt-0.5 truncate text-[10px] text-[#42536b]">{shot.imageUrl}</div>
                </div>
                <form action={deleteShot}>
                  <input type="hidden" name="shotId" value={shot.id} />
                  <input type="hidden" name="productId" value={product.id} />
                  <button type="submit" className="text-[11px] text-[#ff8a9b] hover:underline">
                    删除
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>

        <form action={addShot} className="mt-4 space-y-3 rounded-lg border border-dashed border-line-2 p-4">
          <input type="hidden" name="productId" value={product.id} />
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="标题">
              <Input name="title" placeholder="流量总览" required />
            </Field>
            <Field label="图片地址">
              <Input name="imageUrl" placeholder="/shots/xxx.svg" required />
            </Field>
            <Field label="说明" className="sm:col-span-2">
              <Input name="caption" placeholder="一句话描述这张界面在做什么" />
            </Field>
          </div>
          <button type="submit" className="rounded-lg border border-line-2 px-4 py-2 text-[12px] text-dim hover:text-fg">
            添加截图
          </button>
        </form>
      </Card>
    </div>
  );
}
