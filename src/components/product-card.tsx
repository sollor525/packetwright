import Link from "next/link";
import { ArrowRight } from "@/components/icons";
import { accent } from "@/lib/utils";
import type { Product, Screenshot } from "@prisma/client";

/** 以用途和适用问题介绍项目，只在作者提供配图时展示图片。 */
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
        <Link
            href={"/projects/" + product.slug}
            className="card card-hover group flex flex-col overflow-hidden"
        >
            <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-line">
                {shot ? (
                    <>
                        <img
                            src={shot.imageUrl}
                            alt={shot.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
                    </>
                ) : (
                    /* 没有配图时用品牌色渐变占位，保证同一行卡片高度一致 */
                    <div
                        className="flex h-full w-full items-end p-5"
                        style={{
                            background: `radial-gradient(120% 140% at 12% 0%, ${a.glow}, transparent 62%), linear-gradient(180deg, rgba(255,255,255,0.028), rgba(255,255,255,0.008))`,
                        }}
                    >
                        <span className="mono text-[10.5px] tracking-[0.2em]" style={{ color: a.text }}>
                            {product.category}
                        </span>
                    </div>
                )}
                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-ink/70 px-2.5 py-1 text-[11px] text-fg/90 backdrop-blur">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.dot }} />
                    {product.category}
                </span>
            </div>

            <div className="flex flex-1 flex-col p-6">
                <h3 className="text-[19px] font-semibold leading-snug tracking-tight text-fg transition-colors group-hover:text-brand">
                    {product.name}
                </h3>
                {product.tagline && (
                    <p className="mt-2.5 text-[13.5px] font-medium leading-6 text-fg/85">{product.tagline}</p>
                )}
                <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-7 text-dim">{product.summary}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] text-brand">
                    了解详情
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
            </div>
        </Link>
    );
}
