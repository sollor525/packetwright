import Link from "next/link";
import ProductForm from "@/components/admin/product-form";
import AdminNotice from "@/components/admin/notice";

/** 提供新建产品入口。保存草稿或发布后进入该产品的编辑页。 */
export default async function NewProductPage({
    searchParams,
}: {
    searchParams: Promise<{ err?: string; error?: string }>;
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

            {sp.error && <p role="alert">{sp.error}</p>}
            <AdminNotice err={sp?.err} />

            <p className="max-w-2xl text-[12.5px] leading-6 text-[#64748b]">
                先填基础信息与概览，保存后可补充 Markdown 或 HTML 手册和界面截图。
            </p>
            <ProductForm />
        </div>
    );
}
