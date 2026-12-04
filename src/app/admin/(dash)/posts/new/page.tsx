import Link from "next/link";
import PostForm from "@/components/admin/post-form";
import AdminNotice from "@/components/admin/notice";

/** 新文章可手写或进入资料导入页，保存后可继续预览和编辑。 */
export default async function NewPostPage({
    searchParams,
}: {
    searchParams: Promise<{ err?: string; error?: string }>;
}) {
    const sp = await searchParams;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
                <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
                    ← 概览
                </Link>
                <span className="text-[#2a3648]">/</span>
                <h1 className="text-[20px] font-semibold text-fg">新建文章</h1>
            </div>

            {sp.error && <p role="alert">{sp.error}</p>}
            <AdminNotice err={sp?.err} />

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-white/[0.02] px-4 py-3">
                <p className="text-[12.5px] leading-6 text-dim">
                    已经有写好的文档？Markdown / HTML
                    可以整篇直接拖进来，标题、摘要、标签、阅读时长会自动解析。
                </p>
                <Link href="/admin/posts/import" className="btn btn-primary !h-8 !px-3 !text-[12px]">
                    导入文档 →
                </Link>
            </div>

            <PostForm />
        </div>
    );
}
