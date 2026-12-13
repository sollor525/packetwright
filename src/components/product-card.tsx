import Link from "next/link";
import type { Product, Screenshot } from "@prisma/client";
import { ArrowRight } from "./icons";

/** 项目目录使用一行介绍一个项目，只有作者提供了真实截图才显示缩略图。 */
export default function ProductCard({
    product,
    compact = false,
}: {
    /** 仅含当前公开版的项目介绍与首张截图。 */
    product: Pick<Product, "slug" | "name" | "category" | "tagline" | "summary"> & {
        shots: Pick<Screenshot, "imageUrl" | "title">[];
    };
    /** 首页显示一句用途，目录可同时阅读完整摘要。 */ compact?: boolean;
}) {
    const shot = product.shots[0];
    return (
        <li>
            <Link href={"/projects/" + product.slug} className={"project-entry" + (shot ? " has-shot" : "")}>
                {shot && (
                    <img
                        src={shot.imageUrl}
                        alt={shot.title}
                        width={168}
                        height={74}
                        loading="lazy"
                        decoding="async"
                    />
                )}
                <div className="entry-copy">
                    <div className="entry-heading">
                        <h3>{product.name}</h3>
                        {product.category && <span>{product.category}</span>}
                    </div>
                    {(product.tagline || product.summary) && <p>{product.tagline || product.summary}</p>}
                    {!compact && product.tagline && product.summary && (
                        <p className="entry-summary">{product.summary}</p>
                    )}
                </div>
                <ArrowRight className="entry-arrow" />
            </Link>
        </li>
    );
}
