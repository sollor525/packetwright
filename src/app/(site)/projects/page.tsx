import ProductBrowser from "@/components/product-browser";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "项目", description: "已经做出来的项目，以及每个项目解决的问题和当前状态。" };

/** 仅列出已发布项目；后台草稿不会进入分类数量和列表。 */
export default async function ProjectsPage() {
    const all = await prisma.product.findMany({
        where: { deletedAt: null, published: true },
        select: {
            id: true,
            slug: true,
            name: true,
            category: true,
            accent: true,
            tagline: true,
            summary: true,
            status: true,
            version: true,
            shots: { select: { imageUrl: true, title: true }, orderBy: { sort: "asc" }, take: 1 },
        },
        orderBy: { sort: "asc" },
    });

    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[340px] grid-lines opacity-55" />

            <div className="shell relative space-y-10 pt-14 pb-16">
                <header>
                    <h1 className="display-title">项目</h1>
                    <p className="lead mt-5">
                        自己做的项目都放在这里。每个项目都从它要解决的问题讲起：适合什么场景、怎么做的、现在是什么状态。点进去可以看到实现说明和界面截图。
                    </p>
                </header>

                {all.length > 0 ? (
                    <ProductBrowser products={all} />
                ) : (
                    <div className="card px-6 py-16 text-center">
                        <p className="text-[15px] font-medium text-fg">项目还没发布</p>
                        <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                            第一个项目整理好之后会出现在这里。
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
