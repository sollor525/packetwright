import Link from "next/link";
import type { Product, Screenshot } from "@prisma/client";
import { accent, parseFeatures } from "@/lib/utils";
import { ArrowUpRight } from "@/components/icons";

type P = Product & { shots?: Screenshot[] };

export default function ProductCard({ product, large = false }: { product: P; large?: boolean }) {
  const a = accent(product.accent);
  const cover = product.shots?.[0]?.imageUrl;
  const featureCount = parseFeatures(product.features).length;

  return (
    <Link
      href={`/products/${product.slug}`}
      className="card card-hover group flex flex-col overflow-hidden"
    >
      <div className="relative overflow-hidden border-b border-line bg-ink-2">
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{ background: `radial-gradient(circle at 30% 0%, ${a.glow}, transparent 60%)` }}
        />
        {cover ? (
          <img
            src={cover}
            alt={`${product.name} 界面预览`}
            className={`w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] ${
              large ? "aspect-[16/9]" : "aspect-[16/10]"
            }`}
          />
        ) : (
          <div className={`${large ? "aspect-[16/9]" : "aspect-[16/10]"} grid place-items-center`}>
            <span className="mono text-4xl" style={{ color: a.text }}>
              {product.name.slice(0, 2)}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-ink to-transparent" />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2">
          <span
            className="mono text-[10.5px] tracking-[0.16em]"
            style={{ color: a.text }}
          >
            {product.category.toUpperCase()}
          </span>
          <span className="h-1 w-1 rounded-full bg-line-2" />
          <span className="mono text-[10.5px] text-faint">{product.version}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: product.status === "已发布" ? "#2ee6c8" : "#ffb84d" }}
            />
            <span className="text-[11px] text-dim">{product.status}</span>
          </span>
        </div>

        <h3 className={`mt-3 font-semibold tracking-tight text-fg ${large ? "text-2xl" : "text-xl"}`}>
          {product.name}
        </h3>
        <p className="mt-1 text-[13.5px] text-dim">{product.tagline}</p>
        <p className="mt-3 line-clamp-2 text-[13px] leading-6 text-faint">{product.summary}</p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {product.stack
            .split("·")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 4)
            .map((s) => (
              <span key={s} className="tag">
                {s}
              </span>
            ))}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[12.5px] text-dim">
          <span className="mono">
            {featureCount} 项能力 · {product.shots?.length ?? 0} 张界面
          </span>
          <span className="flex items-center gap-1 transition-colors group-hover:text-brand">
            查看详情
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
