import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PostForm from "@/components/admin/post-form";
import AdminNotice from "@/components/admin/notice";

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

      <AdminNotice saved={sp?.saved} err={sp?.err} />

      <PostForm post={post} />
    </div>
  );
}
