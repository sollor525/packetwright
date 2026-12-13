import EditorForm from "@/components/admin/editor-form";
import type { Post } from "@prisma/client";
import Link from "next/link";
import { savePost } from "@/app/admin/actions";
import { Card, Field, Input, Select, Textarea } from "@/components/admin/ui";
import { toDateInput } from "@/lib/utils";

/** 编辑文章及原稿格式；保存草稿与发布使用不同的提交按钮。 */
export default function PostForm({ post }: { post?: Post }) {
    const isHtml = post?.contentFormat === "html";

    return (
        <EditorForm save={savePost} version={post?.editVersion} label="文章编辑" className="space-y-5">
            {post && <input type="hidden" name="id" value={post.id} />}

            <Card title="文章信息" desc="标题与摘要会出现在列表与 SEO 描述里">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="标题" className="sm:col-span-2">
                        <Input
                            name="title"
                            defaultValue={post?.title ?? ""}
                            placeholder="VPP 数据面选型..."
                            required
                        />
                    </Field>
                    <Field label="URL slug" hint="/blog/{slug}">
                        <Input
                            name="slug"
                            readOnly={!!post}
                            defaultValue={post?.slug ?? ""}
                            placeholder="vpp-afxdp-vs-dpdk"
                            required
                        />
                    </Field>
                    <Field label="标签" hint="用逗号分隔">
                        <Input name="tags" defaultValue={post?.tags ?? ""} placeholder="VPP,DPDK,性能优化" />
                    </Field>
                    <Field label="发布日期">
                        <Input
                            type="date"
                            name="publishedAt"
                            defaultValue={toDateInput(post?.publishedAt ?? new Date())}
                        />
                    </Field>
                    <Field label="预计阅读时长（分钟）">
                        <Input type="number" name="readMinutes" defaultValue={post?.readMinutes ?? 8} />
                    </Field>
                    <Field label="摘要" className="sm:col-span-2">
                        <Textarea name="excerpt" rows={3} defaultValue={post?.excerpt ?? ""} />
                    </Field>
                </div>
            </Card>

            <Card
                title="正文"
                desc={
                    isHtml
                        ? "HTML 正文：只渲染 body 内容，样式限定在正文容器内"
                        : "Markdown：支持表格、代码块、引用"
                }
                action={
                    <Link
                        href="/admin/posts/import"
                        className="rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim hover:text-fg"
                    >
                        导入文档
                    </Link>
                }
            >
                <div className="mb-3 grid gap-3 sm:grid-cols-2">
                    <Field label="正文格式" hint="导入 WorkBuddy 导出的报告时选 HTML">
                        <Select name="contentFormat" defaultValue={post?.contentFormat ?? "markdown"}>
                            <option value="markdown">Markdown</option>
                            <option value="html">HTML（整篇文档）</option>
                        </Select>
                    </Field>
                    {post?.sourceFile && (
                        <div className="flex items-end">
                            <span className="mono truncate text-[10.5px] text-[#4d5d75]">
                                导入自 {post.sourceFile}
                            </span>
                        </div>
                    )}
                </div>

                <Textarea
                    name="content"
                    rows={28}
                    defaultValue={post?.content ?? ""}
                    className="mono !text-[12px]"
                    placeholder={isHtml ? "<article>…</article>" : "## 背景\n\n正文…"}
                />
            </Card>

            <div className="flex items-center gap-3">
                <button type="submit" className="btn">
                    保存草稿
                </button>
                <button type="submit" name="intent" value="publish" className="btn btn-primary">
                    核对并发布文章
                </button>
            </div>
        </EditorForm>
    );
}
