import Link from "next/link";
import { prisma } from "@/lib/db";
import ProductCard from "@/components/product-card";
import { ArrowRight, ArrowUpRight, BookIcon, PlayIcon } from "@/components/icons";
import { fmtDate, parseTags } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PRINCIPLES = [
  {
    k: "01",
    t: "数据面优先",
    d: "任何检测能力都必须先回答「丢不丢包」。VPP / DPDK / AF_XDP 的选型，取决于链路位置而不是技术偏好。",
  },
  {
    k: "02",
    t: "检测要可解释",
    d: "不迷信模型打分。每条告警都要能说清是哪个规则、哪条流、哪个指纹触发的。",
  },
  {
    k: "03",
    t: "存储算成本",
    d: "40 亿条/天的元数据不能用日志思路存。列存、预聚合、冷热分层是设计的第一性问题。",
  },
  {
    k: "04",
    t: "告警要可行动",
    d: "把 IP 还原成「谁在用」，告警才有优先级。资产画像是检测系统的另一半。",
  },
];

export default async function HomePage() {
  const [products, posts, postCount] = await Promise.all([
    prisma.product.findMany({
      where: { featured: true },
      include: { shots: { orderBy: { sort: "asc" }, take: 1 } },
      orderBy: { sort: "asc" },
    }),
    prisma.post.findMany({
      where: { published: true },
      orderBy: { publishedAt: "desc" },
      take: 3,
    }),
    prisma.post.count({ where: { published: true } }),
  ]);

  return (
    <>
      {/* ---------------- HERO ---------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-lines" />
        <div className="pointer-events-none absolute -top-32 left-1/4 h-[420px] w-[620px] glow-cyan blur-2xl" />
        <div className="pointer-events-none absolute -top-10 right-0 h-[320px] w-[420px] glow-violet blur-2xl" />

        <div className="shell relative grid items-center gap-14 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div className="fade-up">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-2 rounded-full border border-line-2 bg-white/[0.03] px-3 py-1.5">
                <span className="live-dot" />
                <span className="mono text-[11px] tracking-[0.14em] text-dim">
                  个人实验室 · 持续运行中
                </span>
              </span>
            </div>

            <h1 className="mt-7 text-[38px] font-semibold leading-[1.18] tracking-tight text-fg sm:text-[52px]">
              把流量看清楚，
              <br />
              <span className="bg-gradient-to-r from-brand via-[#6ee7ff] to-brand-2 bg-clip-text text-transparent">
                把风险讲明白。
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-[15px] leading-8 text-dim">
              这里是我独立设计并实现的网络安全产品集合：
              <span className="text-fg">NDR 全流量检测</span>、
              <span className="text-fg">API 安全监测</span>、
              <span className="text-fg">IPS 入侵防御</span>。
              每个产品都附带完整手册、真实界面与可体验的 Demo，以及把它们做出来时踩过的坑。
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/products" className="btn btn-primary group">
                浏览产品
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/blog" className="btn">
                <BookIcon className="h-4 w-4" />
                技术博客
              </Link>
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-7">
              {[
                { v: `${products.length}`, l: "自研产品" },
                { v: `${postCount}`, l: "技术长文" },
                { v: "25G", l: "线速处理" },
              ].map((s) => (
                <div key={s.l}>
                  <dt className="mono text-2xl font-semibold text-fg">{s.v}</dt>
                  <dd className="mt-1 text-[12px] tracking-wide text-faint">{s.l}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* 终端卡片 */}
          <div className="fade-up relative" style={{ animationDelay: "120ms" }}>
            <div className="card overflow-hidden bg-[#060a13]/90 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)]">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/80" />
                <span className="mono ml-2 text-[11px] text-faint">
                  root@edge-01: ~/xflow
                </span>
              </div>
              <pre className="mono overflow-x-auto px-5 py-5 text-[12.2px] leading-[1.85] text-[#9fb0c8]">
{`$ `}<span className="text-brand">xflow-cli</span>{` status --sensor edge-01

sensor      `}<span className="text-fg">edge-01</span>{`  (af_xdp · 25G×2)
rx / tx     18.2 / 17.9 Gbps
workers     8 running · 0 dropped
flows       412,830 active
protocols   `}<span className="text-[#6ee7ff]">http 41%</span>{`  tls 33%  dns 9%
alerts      3 high · 27 medium · 142 low
rules       12,804 loaded · 1.7 μs avg
uptime      63d 04:12:08

$ `}<span className="text-brand">_</span>
              </pre>
              <div className="flex items-center justify-between border-t border-line bg-white/[0.015] px-4 py-2.5">
                <span className="mono text-[10.5px] tracking-[0.14em] text-faint">
                  LIVE TELEMETRY
                </span>
                <span className="flex items-center gap-1.5 text-[10.5px] text-dim">
                  <span className="live-dot" /> streaming
                </span>
              </div>
            </div>

            <div className="card absolute -bottom-8 -left-6 hidden w-52 p-3.5 backdrop-blur-xl sm:block">
              <div className="flex items-center justify-between">
                <span className="mono text-[10px] tracking-[0.14em] text-faint">ALERT</span>
                <span className="tag !border-danger/40 !text-danger">HIGH</span>
              </div>
              <p className="mt-2 text-[12.5px] leading-5 text-fg">
                横向移动 · 域控 SMB 会话异常
              </p>
              <p className="mono mt-1 text-[10.5px] text-faint">10.10.3.9 → 10.20.1.4:445</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- PRODUCTS ---------------- */}
      <section className="shell py-16" id="products">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow">PRODUCTS</div>
            <h2 className="mt-3 text-[28px] font-semibold tracking-tight text-fg">
              三个产品，一条主线
            </h2>
            <p className="mt-2 max-w-xl text-[14px] leading-7 text-dim">
              从网络层到应用层：抓全流量、看清 API、挡住攻击。每个产品都可以点开看手册、界面和在线 Demo。
            </p>
          </div>
          <Link
            href="/products"
            className="group flex items-center gap-1.5 text-[13px] text-dim transition-colors hover:text-brand"
          >
            全部产品
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="mt-9 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* ---------------- PRINCIPLES ---------------- */}
      <section className="relative border-y border-line bg-ink-2/60">
        <div className="shell py-16">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <div className="eyebrow">ENGINEERING NOTES</div>
              <h2 className="mt-3 text-[28px] font-semibold tracking-tight text-fg">
                做安全产品时，
                <br />
                我坚持的四件事
              </h2>
              <p className="mt-4 max-w-sm text-[14px] leading-7 text-dim">
                这些不是口号，是踩过坑之后形成的判断标准。每一条都能在右侧产品的手册里找到对应的实现细节。
              </p>
              <Link
                href="/about"
                className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-brand hover:underline"
              >
                关于作者与技术选型
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {PRINCIPLES.map((p) => (
                <div key={p.k} className="card p-5">
                  <div className="mono text-[11px] tracking-[0.18em] text-brand/70">{p.k}</div>
                  <h3 className="mt-3 text-[15px] font-semibold text-fg">{p.t}</h3>
                  <p className="mt-2 text-[12.5px] leading-6 text-faint">{p.d}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- BLOG ---------------- */}
      <section className="shell py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow">JOURNAL</div>
            <h2 className="mt-3 text-[28px] font-semibold tracking-tight text-fg">最近在写</h2>
          </div>
          <Link
            href="/blog"
            className="group flex items-center gap-1.5 text-[13px] text-dim transition-colors hover:text-brand"
          >
            全部文章
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="mt-8 divide-y divide-line border-y border-line">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={`/blog/${post.slug}`}
              className="group grid gap-3 py-6 transition-colors hover:bg-white/[0.015] md:grid-cols-[110px_1fr_auto] md:items-start md:gap-6"
            >
              <span className="mono text-[12px] text-faint">{fmtDate(post.publishedAt)}</span>
              <div>
                <h3 className="text-[16.5px] font-medium text-fg transition-colors group-hover:text-brand">
                  {post.title}
                </h3>
                <p className="mt-1.5 line-clamp-1 text-[13px] text-faint">{post.excerpt}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {parseTags(post.tags).map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <span className="mono self-center text-[11.5px] text-faint">
                {post.readMinutes} min
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------------- CTA ---------------- */}
      <section className="shell pb-8">
        <div className="card relative overflow-hidden p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 glow-cyan blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 glow-violet blur-2xl" />
          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-fg sm:text-[28px]">
                想看看它们跑起来的样子？
              </h2>
              <p className="mt-2 max-w-xl text-[14px] leading-7 text-dim">
                每个产品页都有在线 Demo 入口（只读演示环境，含脱敏流量数据）。也可以直接翻手册，看部署细节。
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/products/xflow-ndr" className="btn btn-primary">
                <PlayIcon className="h-4 w-4" />
                进入 NDR Demo
              </Link>
              <Link href="/about#contact" className="btn">
                联系我
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
