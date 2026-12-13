import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PostForm from "@/components/admin/post-form";
import { draftView } from "@/lib/library/pages";
import History from "@/components/admin/history";
import WithdrawButton from "@/components/admin/withdraw-button";
import AdminNotice from "@/components/admin/notice";

export const dynamic = "force-dynamic";

/** 读取文章的当前编辑版与修订历史，供管理员审核、回退及发布。 */
export default async function EditPostPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ saved?: string; err?: string; error?: string }>;
}) {
    const { id } = await params;
    const sp = await searchParams;
    const post = await prisma.post.findUnique({ where: { id, deletedAt: null } });
    if (!post) notFound();

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
                <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
                    ← 概览
                </Link>
                <span className="text-[#2a3648]">/</span>
                <h1 className="max-w-xl truncate text-[20px] font-semibold text-fg">{post.title}</h1>
                <span className={`tag ${post.published ? "!border-brand/40 !text-brand" : ""}`}>
                    {post.published ? "访客可见" : "草稿"}
                </span>
                <div className="ml-auto flex items-center gap-3">
                    <Link
                        href={`/admin/preview/blog/${post.slug}`}
                        target="_blank"
                        className="text-[12px] text-[#64748b] hover:text-brand"
                    >
                        前台预览 ↗
                    </Link>
                    {post.published && (
                        <WithdrawButton
                            kind="post"
                            id={post.id}
                            version={post.editVersion}
                            title={post.title}
                        />
                    )}
                </div>
            </div>

            <AdminNotice saved={sp?.saved} err={sp?.err} />

            {sp.error && <p role="alert">{sp.error}</p>}
            <PostForm post={draftView(post)} />
            {post.draft && (
                <Link className="btn" href={"/admin/review/post/" + post.id}>
                    核对已保存的草稿
                </Link>
            )}
            <History kind="post" id={post.id} published={post.published} />
        </div>
    );
}
