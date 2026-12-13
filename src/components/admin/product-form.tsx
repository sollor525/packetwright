import EditorForm from "@/components/admin/editor-form";
import type { Product } from "@prisma/client";
import { saveProduct } from "@/app/admin/actions";
import { Field, Input, Select, Textarea, Card } from "./ui";
import { featuresToLines } from "@/lib/utils";

/** 编辑项目介绍及既有元数据；分开保存草稿与发布两个动作，已分配的网址只读。 */
export default function ProductForm({ product: p }: { product?: Product }) {
    return (
        <EditorForm save={saveProduct} version={p?.editVersion} label="项目编辑" className="space-y-4">
            {p && <input type="hidden" name="id" value={p.id} />}
            <Card title="项目介绍">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="项目名称">
                        <Input name="name" required defaultValue={p?.name} />
                    </Field>
                    <Field label="固定网址段">
                        <Input name="slug" required readOnly={!!p} defaultValue={p?.slug} />
                    </Field>
                    <Field label="分类">
                        <Input name="category" defaultValue={p?.category ?? "网络安全"} />
                    </Field>
                    <Field label="一句话用途">
                        <Input name="tagline" defaultValue={p?.tagline} />
                    </Field>
                    <Field label="摘要" className="sm:col-span-2">
                        <Textarea name="summary" rows={3} defaultValue={p?.summary} />
                    </Field>
                    <Field label="正文格式">
                        <Select name="contentFormat" defaultValue={p?.contentFormat || "markdown"}>
                            <option value="markdown">Markdown</option>
                            <option value="html">HTML</option>
                        </Select>
                    </Field>
                    <Field label="排序">
                        <Input type="number" name="sort" defaultValue={p?.sort ?? 10} />
                    </Field>
                    <Field label="介绍正文" className="sm:col-span-2">
                        <Textarea name="description" rows={15} defaultValue={p?.description} />
                    </Field>
                </div>
            </Card>
            <details className="card p-5">
                <summary>其他项目信息</summary>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="英文名">
                        <Input name="enName" defaultValue={p?.enName} />
                    </Field>
                    <Field label="项目状态">
                        <Input name="status" defaultValue={p?.status} />
                    </Field>
                    <Field label="版本">
                        <Input name="version" defaultValue={p?.version} />
                    </Field>
                    <Field label="技术栈">
                        <Input name="stack" defaultValue={p?.stack} />
                    </Field>
                    <Field label="在线演示地址">
                        <Input name="demoUrl" defaultValue={p?.demoUrl} />
                    </Field>
                    <Field label="源码地址">
                        <Input name="repoUrl" defaultValue={p?.repoUrl} />
                    </Field>
                    <Field label="强调色">
                        <Select name="accent" defaultValue={p?.accent ?? "cyan"}>
                            <option value="cyan">青色</option>
                            <option value="violet">紫色</option>
                            <option value="amber">琥珀色</option>
                            <option value="rose">玫瑰色</option>
                        </Select>
                    </Field>
                    <Field label="核心能力（每行填写标题 | 说明）">
                        <Textarea name="features" defaultValue={p ? featuresToLines(p.features) : ""} />
                    </Field>
                </div>
            </details>
            <label className="block">
                <input type="checkbox" name="featured" defaultChecked={p?.featured ?? true} />{" "}
                发布后在首页展示
            </label>
            <div className="flex gap-3">
                <button className="btn" type="submit">
                    保存草稿
                </button>
                <button className="btn btn-primary" name="intent" value="publish">
                    核对并发布项目
                </button>
            </div>
        </EditorForm>
    );
}
