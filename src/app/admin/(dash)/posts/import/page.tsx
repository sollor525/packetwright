import Link from "next/link";
import ImportForm from "@/components/admin/import-form";

export const dynamic = "force-dynamic";

export default async function ImportPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const saved = Number(sp.saved ?? 0) || 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
          ← 概览
        </Link>
        <span className="text-[#2a3648]">/</span>
        <h1 className="text-[20px] font-semibold text-fg">导入文档</h1>
      </div>

      <p className="max-w-3xl text-[12.5px] leading-6 text-[#64748b]">
        把 WorkBuddy 导出的技术方案、复盘报告、Markdown 笔记直接变成博客文章。Markdown 走原来的渲染器，
        HTML 会抽出正文与内联样式，样式限定在正文容器内，脚本与外部资源会被清掉。
      </p>

      {sp.err === "empty" && (
        <div className="rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-4 py-2.5 text-[12px] text-[#ff8a9b]">
          没有可导入的内容，请先添加文件。
        </div>
      )}
      {sp.err === "parse" && (
        <div className="rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-4 py-2.5 text-[12px] text-[#ff8a9b]">
          提交的数据无法解析，请重试或分几次导入。
        </div>
      )}

      <ImportForm saved={saved} />
    </div>
  );
}
