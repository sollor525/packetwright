import ImportForm from "@/components/admin/import-form";
import { prisma } from "@/lib/db";
export const dynamic = "force-dynamic";

/** 读取可选产品；从产品编辑页进入时预选归属。 */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
    const [products, params] = await Promise.all([
        prisma.product.findMany({
            where: { deletedAt: null },
            select: { name: true, slug: true },
            orderBy: { sort: "asc" },
        }),
        searchParams,
    ]);
    return (
        <div className="space-y-5">
            <h1 className="text-2xl">导入图文资料</h1>
            <ImportForm products={products} initial={params.product || ""} />
        </div>
    );
}
