import Link from "next/link";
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
    return (
        <Link href={"/products/" + product.slug} className="card card-hover overflow-hidden">
            {shot && (
                <img src={shot.imageUrl} alt={shot.title} className="aspect-video w-full object-cover" />
            )}
            <div className="p-6">
                <span className="text-sm" style={{ color: accent(product.accent).text }}>
                    {product.category}
                </span>
                <h3 className="mt-2 text-xl font-semibold">{product.name}</h3>
                {product.tagline && <p className="mt-4 font-medium">{product.tagline}</p>}
                <p className="mt-2 leading-7 text-dim">{product.summary}</p>
            </div>
        </Link>
    );
}
