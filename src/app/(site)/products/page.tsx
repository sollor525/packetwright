import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import ProductCard from "@/components/product-card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "产品矩阵",
  description: "NDR 全流量检测、API 安全监测、IPS 入侵防御——每个产品的手册、界面与 Demo。",
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const sp = await searchParams;
  const current = sp.c || "";

  const all = await prisma.product.findMany({
    include: { shots: { orderBy: { sort: "asc" }, take: 1 } },
    orderBy: { sort: "asc" },
  });

  const categories = Array.from(new Set(all.map((p) => p.category)));
  const list = current ? all.filter((p) => p.category === current) : all;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 grid-lines opacity-70" />

      <div className="shell relative pt-16">
        <div className="eyebrow">PRODUCTS</div>
        <h1 className="mt-3 max-w-3xl text-[34px] font-semibold leading-tight tracking-tight text-fg sm:text-[42px]">
          从网络层到应用层，
          <br className="hidden sm:block" />
          我自己在用的三套系统。
        </h1>
        <p className="mt-5 max-w-2xl text-[14.5px] leading-8 text-dim">
          每个产品都是完整可部署的系统，不是 PPT。点进去能看到架构说明、完整手册、真实运行界面，
          以及一个只读的在线 Demo。
        </p>

        <div className="mt-9 flex flex-wrap items-center gap-2">
          <Link
            href="/products"
            className={`rounded-full border px-4 py-1.5 text-[12.5px] transition-colors ${
              current === ""
                ? "border-brand/40 bg-brand/10 text-brand"
                : "border-line-2 bg-white/[0.02] text-dim hover:text-fg"
            }`}
          >
            全部 · {all.length}
          </Link>
          {categories.map((c) => (
            <Link
              key={c}
              href={`/products?c=${encodeURIComponent(c)}`}
              className={`rounded-full border px-4 py-1.5 text-[12.5px] transition-colors ${
                current === c
                  ? "border-brand/40 bg-brand/10 text-brand"
                  : "border-line-2 bg-white/[0.02] text-dim hover:text-fg"
              }`}
            >
              {c} · {all.filter((p) => p.category === c).length}
            </Link>
          ))}
        </div>

        <div className="mt-9 grid gap-6 pb-16 md:grid-cols-2">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} large />
          ))}
        </div>
      </div>
    </div>
  );
}
