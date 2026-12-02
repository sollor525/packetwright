import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="relative mt-24 border-t border-line">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -bottom-40 left-1/2 h-80 w-[720px] -translate-x-1/2 glow-cyan blur-3xl" />
      </div>
      <div className="shell relative py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-brand/30 bg-brand/10">
                <span className="mono text-[13px] font-bold text-brand">PW</span>
              </span>
              <span className="mono text-[13px] font-semibold tracking-[0.18em]">PACKETWRIGHT</span>
            </div>
            <p className="mt-4 max-w-sm text-[13.5px] leading-7 text-dim">
              一个人写代码、跑流量、抓包分析的地方。这里发布我做的网络安全产品，
              以及把它们做出来时踩过的坑。
            </p>
          </div>

          <div>
            <div className="mono text-[11px] tracking-[0.2em] text-faint">NAVIGATION</div>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-dim">
              <li><Link href="/products" className="hover:text-brand">产品矩阵</Link></li>
              <li><Link href="/blog" className="hover:text-brand">技术博客</Link></li>
              <li><Link href="/about" className="hover:text-brand">关于作者</Link></li>
              <li><Link href="/admin" className="hover:text-brand">后台管理</Link></li>
            </ul>
          </div>

          <div>
            <div className="mono text-[11px] tracking-[0.2em] text-faint">STACK</div>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-dim">
              <li className="mono text-[12.5px]">Next.js 15 · App Router</li>
              <li className="mono text-[12.5px]">Prisma ORM</li>
              <li className="mono text-[12.5px]">PostgreSQL / SQLite</li>
              <li className="mono text-[12.5px]">Tailwind CSS v4</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[12px] text-faint md:flex-row md:items-center">
          <span className="mono">© {new Date().getFullYear()} PACKETWRIGHT · 保留所有权利</span>
          <span className="mono flex items-center gap-2">
            <span className="live-dot" /> all systems operational
          </span>
        </div>
      </div>
    </footer>
  );
}
