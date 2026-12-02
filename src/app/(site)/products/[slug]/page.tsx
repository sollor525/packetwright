import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import Markdown from "@/components/markdown";
import { accent, fmtDate, parseFeatures } from "@/lib/utils";
import { ArrowRight, ArrowUpRight, BookIcon, PlayIcon, TerminalIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

async function getProduct(slug: string) {
  return prisma.product.findUnique({
    where: { slug },
    include: {
      docs: { orderBy: { sort: "asc" } },
      shots: { orderBy: { sort: "asc" } },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "产品不存在" };
  return {
    title: `${product.name} · ${product.tagline}`,
    description: product.summary,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const a = accent(product.accent);
  const features = parseFeatures(product.features);
  const hasDemo = Boolean(product.demoUrl);

  const nav = [
    { id: "overview", label: "概览" },
    { id: "features", label: `核心能力 (${features.length})` },
    { id: "shots", label: `界面 (${product.shots.length})` },
    { id: "docs", label: `手册 (${product.docs.length})` },
  ];

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-lines opacity-60" />
      <div
        className="pointer-events-none absolute -top-24 right-0 h-[360px] w-[560px] blur-2xl"
        style={{ background: `radial-gradient(circle, ${a.glow}, transparent 65%)` }}
      />

      <div className="shell relative">
        {/* 面包屑 */}
        <nav className="flex items-center gap-2 pt-8 text-[12px] text-faint">
          <Link href="/products" className="hover:text-brand">
            产品
          </Link>
          <span>/</span>
          <span className="text-dim">{product.category}</span>
          <span>/</span>
          <span className="text-fg">{product.name}</span>
        </nav>

        {/* 头部 */}
        <header className="mt-6 grid gap-8 border-b border-line pb-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full border px-2.5 py-1 text-[11px]"
                style={{
                  color: a.text,
                  borderColor: a.ring,
                  background: a.glow,
                }}
              >
                {product.category}
              </span>
              <span className="tag">{product.version}</span>
              <span className="tag">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: product.status === "已发布" ? "#2ee6c8" : "#ffb84d" }}
                />
                {product.status}
              </span>
            </div>

            <h1 className="mt-4 text-[36px] font-semibold leading-tight tracking-tight text-fg sm:text-[46px]">
              {product.name}
            </h1>
            <p className="mono mt-1.5 text-[12px] tracking-[0.16em] text-faint">
              {product.enName}
            </p>
            <p className="mt-4 max-w-2xl text-[15px] leading-8 text-dim">{product.summary}</p>

            <div className="mt-7 flex flex-wrap gap-3">
              {hasDemo && (
                <a href={product.demoUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
                  <PlayIcon className="h-4 w-4" />
                  在线 Demo
                </a>
              )}
              {product.docs[0] && (
                <Link href={`/products/${product.slug}/docs/${product.docs[0].slug}`} className="btn">
                  <BookIcon className="h-4 w-4" />
                  阅读手册
                </Link>
              )}
              {product.repoUrl && (
                <a href={product.repoUrl} target="_blank" rel="noreferrer" className="btn">
                  <TerminalIcon className="h-4 w-4" />
                  源码
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-1 lg:text-right">
            <div>
              <div className="mono text-[10.5px] tracking-[0.16em] text-faint">TECH STACK</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5 lg:justify-end">
                {product.stack
                  .split("·")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((s) => (
                    <span key={s} className="tag">
                      {s}
                    </span>
                  ))}
              </div>
            </div>
            <div>
              <div className="mono text-[10.5px] tracking-[0.16em] text-faint">LAST UPDATE</div>
              <div className="mono mt-1.5 text-[13px] text-dim">{fmtDate(product.updatedAt)}</div>
            </div>
          </div>
        </header>

        {/* 主体 */}
        <div className="grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0 space-y-16">
            {/* 概览 */}
            <section id="overview" className="scroll-mt-24">
              <div className="mb-6 flex items-center gap-3">
                <h2 className="text-[20px] font-semibold text-fg">产品概览</h2>
                <span className="hairline flex-1" />
              </div>
              <Markdown content={product.description} />
            </section>

            {/* 能力 */}
            <section id="features" className="scroll-mt-24">
              <div className="mb-6 flex items-center gap-3">
                <h2 className="text-[20px] font-semibold text-fg">核心能力</h2>
                <span className="hairline flex-1" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {features.map((f, i) => (
                  <div key={f.title} className="card card-hover p-5">
                    <div className="flex items-start gap-3">
                      <span
                        className="mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px]"
                        style={{ background: a.glow, color: a.text }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="text-[14.5px] font-semibold text-fg">{f.title}</h3>
                        <p className="mt-1.5 text-[12.5px] leading-6 text-faint">{f.desc}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 界面 */}
            <section id="shots" className="scroll-mt-24">
              <div className="mb-6 flex items-center gap-3">
                <h2 className="text-[20px] font-semibold text-fg">产品界面</h2>
                <span className="hairline flex-1" />
                <span className="mono text-[11px] text-faint">{product.shots.length} 张</span>
              </div>

              <div className="space-y-6">
                {product.shots.map((shot) => (
                  <figure key={shot.id} className="card overflow-hidden">
                    <a href={shot.imageUrl} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={shot.imageUrl}
                        alt={shot.title}
                        className="w-full border-b border-line bg-ink-2"
                      />
                    </a>
                    <figcaption className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-4">
                      <span className="text-[13.5px] font-medium text-fg">{shot.title}</span>
                      <span className="text-[12px] leading-6 text-faint">{shot.caption}</span>
                    </figcaption>
                  </figure>
                ))}
                {product.shots.length === 0 && (
                  <p className="text-[13px] text-faint">暂未上传界面截图。</p>
                )}
              </div>
            </section>

            {/* 手册 */}
            <section id="docs" className="scroll-mt-24">
              <div className="mb-6 flex items-center gap-3">
                <h2 className="text-[20px] font-semibold text-fg">手册与文档</h2>
                <span className="hairline flex-1" />
                <span className="mono text-[11px] text-faint">{product.docs.length} 篇</span>
              </div>

              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {product.docs.map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/products/${product.slug}/docs/${doc.slug}`}
                    className="group flex items-center gap-4 bg-white/[0.012] px-5 py-4 transition-colors hover:bg-white/[0.04]"
                  >
                    <span className="mono grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-2 text-[10px] text-dim">
                      DOC
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-medium text-fg group-hover:text-brand">
                          {doc.title}
                        </span>
                        <span className="tag">{doc.kind}</span>
                      </div>
                      <p className="mono mt-1 truncate text-[11px] text-faint">
                        {doc.content.replace(/[#>*`\-\[\]]/g, " ").slice(0, 78)}…
                      </p>
                    </div>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
                ))}
                {product.docs.length === 0 && (
                  <p className="px-5 py-4 text-[13px] text-faint">暂无文档。</p>
                )}
              </div>
            </section>
          </div>

          {/* 右侧栏 */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="card p-5">
                <div className="mono text-[10.5px] tracking-[0.16em] text-faint">ON THIS PAGE</div>
                <ul className="mt-3 space-y-2">
                  {nav.map((n) => (
                    <li key={n.id}>
                      <a
                        href={`#${n.id}`}
                        className="block border-l border-line pl-3 text-[12.5px] text-dim transition-colors hover:border-brand hover:text-fg"
                      >
                        {n.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {hasDemo && (
                <div className="card p-5">
                  <div className="flex items-center gap-2">
                    <span className="live-dot" />
                    <span className="mono text-[10.5px] tracking-[0.16em] text-faint">
                      DEMO ONLINE
                    </span>
                  </div>
                  <p className="mt-3 text-[12.5px] leading-6 text-dim">
                    只读演示环境，内置脱敏流量与攻击样本，可直接体验检测与下钻流程。
                  </p>
                  <a
                    href={product.demoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 flex items-center justify-between rounded-lg border border-line-2 px-3 py-2 text-[12.5px] text-fg transition-colors hover:border-brand/40 hover:text-brand"
                  >
                    打开 Demo
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <p className="mono mt-3 truncate text-[10.5px] text-faint">{product.demoUrl}</p>
                </div>
              )}

              <div className="card p-5">
                <div className="mono text-[10.5px] tracking-[0.16em] text-faint">NEED MORE?</div>
                <p className="mt-3 text-[12.5px] leading-6 text-dim">
                  需要私有化部署、源码授权或定制检测规则，可以直接联系。
                </p>
                <Link
                  href="/about#contact"
                  className="mt-4 flex items-center justify-between text-[12.5px] text-brand"
                >
                  联系方式
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
