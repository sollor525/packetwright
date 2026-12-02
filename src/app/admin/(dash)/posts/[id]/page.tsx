import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PostForm from "@/components/admin/post-form";

export const dynamic = "force-dynamic";

export default async function EditPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
          ← 概览
        </Link>
        <span className="text-[#2a3648]">/</span>
        <h1 className="max-w-xl truncate text-[20px] font-semibold text-fg">{post.title}</h1>
        <Link
          href={`/blog/${post.slug}`}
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
          保存失败：标题与 slug 不能为空。
        </div>
      )}

      <PostForm post={post} />
    </div>
  );
}
