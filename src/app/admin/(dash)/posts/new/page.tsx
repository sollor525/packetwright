import Link from "next/link";
import PostForm from "@/components/admin/post-form";

export default function NewPostPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
          ← 概览
        </Link>
        <span className="text-[#2a3648]">/</span>
        <h1 className="text-[20px] font-semibold text-fg">新建文章</h1>
      </div>
      <PostForm />
    </div>
  );
}
