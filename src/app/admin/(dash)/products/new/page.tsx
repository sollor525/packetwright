import Link from "next/link";
import ProductForm from "@/components/admin/product-form";
import AdminNotice from "@/components/admin/notice";

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin" className="text-[12px] text-[#64748b] hover:text-brand">
          ← 概览
        </Link>
        <span className="text-[#2a3648]">/</span>
        <h1 className="text-[20px] font-semibold text-fg">新建产品</h1>
      </div>

      <AdminNotice err={sp?.err} />

      <p className="max-w-2xl text-[12.5px] leading-6 text-[#64748b]">
        先填基础信息与概览，保存后再补充手册（Markdown）和界面截图。
      </p>
      <ProductForm />
    </div>
  );
}
