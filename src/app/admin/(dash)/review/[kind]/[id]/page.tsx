import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { kinds } from "@/lib/library/pages";
import { reviewPage } from "@/lib/library/review";
import { publishReviewed, restoreRevision } from "@/app/admin/actions";
import EditorForm from "@/components/admin/editor-form";

export const dynamic = "force-dynamic";

/** 用同一页比较草稿或指定历史版本，作者确认后才发布或恢复。 */
export default async function Review({
    params,
    searchParams,
}: {
    params: Promise<{ kind: string; id: string }>;
    searchParams: Promise<{ revision?: string }>;
}) {
    await requireAuth();
    const { kind: raw, id } = await params;
    const kind = kinds.safeParse(raw);
    if (!kind.success) notFound();
    const { revision } = await searchParams;
    const data = await prisma.$transaction((tx) => reviewPage(tx, kind.data, id, revision));
    if (!data) notFound();
    return (
        <div className="maintenance-reading space-y-5">
            <Link
                className="text-brand"
                href={"/admin/" + (kind.data === "post" ? "posts/" : "products/") + id}
            >
                ← 返回编辑
            </Link>
            <header>
                <h1 className="text-2xl">{revision ? "对照历史版本" : "发布前核对"}</h1>
                <p className="mt-2 text-dim">
                    {data.title} ·{" "}
                    {revision
                        ? "当前工作稿与所选历史版本"
                        : data.published
                          ? "当前公开版与待发布草稿"
                          : "首次发布的草稿"}
                </p>
            </header>
            {data.date && <time>{data.date.toISOString()}</time>}
            {data.changes.length === 0 && <p>两个版本的可编辑内容相同。</p>}
            {data.changes.map((field) => (
                <section key={field.key} className="review-field">
                    <h2>{field.label}</h2>
                    {field.changes.map((part, i) => (
                        <div key={i} className={part.added ? "review-added" : "review-removed"}>
                            <strong>
                                {part.added
                                    ? revision
                                        ? "所选历史版"
                                        : "待发布"
                                    : revision
                                      ? "当前工作稿"
                                      : "原公开版"}
                            </strong>
                            <pre>{part.text}</pre>
                        </div>
                    ))}
                </section>
            ))}
            <EditorForm
                save={revision ? restoreRevision : publishReviewed}
                version={data.version}
                label="确认版本操作"
                className="mt-5"
            >
                <input type="hidden" name="kind" value={kind.data} />
                <input type="hidden" name="id" value={id} />
                {revision && <input type="hidden" name="revision" value={revision} />}
                <button className="btn btn-primary" type="submit">
                    {revision ? "恢复此版为草稿" : "确认发布"}
                </button>
            </EditorForm>
        </div>
    );
}
