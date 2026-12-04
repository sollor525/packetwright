import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import { accent } from "@/lib/utils";
import type { Product, Screenshot } from "@prisma/client";

/** 以用途和适用问题介绍产品，只在作者提供配图时展示图片。 */
export default function ProductCard({
    product,
}: {
    product: Pick<Product, "slug" | "name" | "category" | "accent" | "tagline" | "summary"> & {
        shots?: Pick<Screenshot, "imageUrl" | "title">[];
    };
}) {
    const shot = product.shots?.[0];
    const a = accent(product.accent);
    return (
        <Link href={"/products/" + product.slug} className="card card-hover group flex flex-col overflow-hidden">
            {shot ? (
                <img src={shot.imageUrl} alt={shot.title} className="aspect-video w-full object-cover" />
            ) : (
                /* 没有配图时用品牌色渐变占位，保证同一行卡片高度一致 */
                <div
                    className="relative flex aspect-[16/7] w-full items-end overflow-hidden border-b border-line p-5"
                    style={{
                        background: `radial-gradient(120% 140% at 12% 0%, ${a.glow}, transparent 62%), linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))`,
                    }}
                >
                    <span className="mono text-[11px] tracking-[0.2em]" style={{ color: a.text }}>
                        {product.category}
                    </span>
                </div>
            )}
            <div className="flex flex-1 flex-col p-6">
                <span className="flex items-center gap-2 text-[12.5px]" style={{ color: a.text }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.dot }} />
                    {product.category}
                </span>
                <h3 className="mt-2.5 text-[20px] font-semibold leading-snug text-fg transition-colors group-hover:text-brand">
                    {product.name}
                </h3>
                {product.tagline && (
                    <p className="mt-3 text-[14.5px] font-medium leading-6 text-fg/90">{product.tagline}</p>
                )}
                <p className="mt-2.5 line-clamp-3 flex-1 text-[13.5px] leading-7 text-dim">{product.summary}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-brand">
                    了解详情
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
            </div>
        </Link>
    );
}
