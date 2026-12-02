import Link from "next/link";
import type { Metadata } from "next";
import { GithubIcon, MailIcon, ArrowUpRight } from "@/components/icons";

export const metadata: Metadata = {
  title: "关于",
  description: "独立安全研发，做 NDR / API 安全 / IPS，关注数据面性能与检测工程化。",
};

const SKILLS = [
  {
    group: "数据面",
    items: ["VPP graph node", "DPDK / AF_XDP", "eBPF (XDP / kprobe)", "C / 高性能网络编程"],
  },
  {
    group: "检测工程",
    items: ["Suricata 规则", "Hyperscan 多模式匹配", "TLS 指纹 (JA3/JA4)", "协议识别与流重组"],
  },
  {
    group: "后端",
    items: ["Go / Node.js", "Next.js Server Actions", "Prisma ORM", "REST / gRPC"],
  },
  {
    group: "数据与运维",
    items: ["ClickHouse", "Kafka", "PostgreSQL / SQLite", "Kubernetes / Ansible"],
  },
];

const TIMELINE = [
  {
    year: "2024 — 现在",
    title: "独立研发 · 三个产品线",
    desc: "把过去几年在甲方和乙方积累的东西做成完整产品：NDR 采集与检测、API 资产治理、inline IPS。",
  },
  {
    year: "2021 — 2024",
    title: "安全厂商 · 检测引擎负责人",
    desc: "负责流量检测引擎的规则编译链与性能优化，把单机吞吐从 8G 推到 40G，规则集从 3 千扩到 1.2 万。",
  },
  {
    year: "2018 — 2021",
    title: "甲方安全 · 流量分析",
    desc: "从零搭了一套全流量留存与溯源系统，第一次意识到「抓不到包」比「不会分析」更致命。",
  },
];

const STACK = [
  {
    layer: "前端",
    choice: "Next.js 15 (App Router) + React 19 + Tailwind CSS v4",
    why: "服务端组件直接查库渲染，产品页与博客天然 SSR，对搜索引擎友好；不需要再额外维护一套 API 层。",
  },
  {
    layer: "后端",
    choice: "Next.js Server Actions + Route Handlers",
    why: "单人维护的后台不需要独立服务。表单提交、鉴权、数据校验都在同一进程内完成，部署只有一个 Node 进程。",
  },
  {
    layer: "ORM",
    choice: "Prisma",
    why: "schema 即类型，迁移与 seed 一体化；切换数据库只改 datasource，不用改一行查询代码。",
  },
  {
    layer: "数据库",
    choice: "SQLite（开发/单机） → PostgreSQL（生产）",
    why: "起步阶段一个文件、零运维；数据模型稳定后迁移 PG，只需要改 DATABASE_URL 并跑一次 db push。",
  },
  {
    layer: "内容",
    choice: "Markdown 存数据库字段",
    why: "手册、博客、产品概览共用同一套 Markdown 渲染管线，后台直接编辑纯文本，不用引入 CMS。",
  },
  {
    layer: "鉴权",
    choice: "HMAC 签名 Cookie + 环境变量口令",
    why: "只有一个管理员，不需要用户表与 OAuth。签名 cookie 防篡改，12 小时过期，够用且攻击面小。",
  },
];

export default function AboutPage() {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 grid-lines opacity-60" />
      <div className="pointer-events-none absolute -top-20 left-1/3 h-72 w-[520px] glow-cyan blur-3xl" />

      <div className="shell relative">
        {/* 头部 */}
        <section className="grid gap-10 pt-16 pb-14 lg:grid-cols-[1fr_300px] lg:items-start">
          <div>
            <div className="eyebrow">ABOUT</div>
            <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-tight text-fg sm:text-[44px]">
              写代码，也跑流量。
            </h1>
            <div className="mt-6 max-w-2xl space-y-4 text-[14.5px] leading-8 text-dim">
              <p>
                我是 <span className="text-fg">Packetwright</span>，一个做网络安全研发的工程师。
                过去八年里，大部分时间在跟数据面、报文解析和检测规则打交道——
                说白了就是<span className="text-fg">让机器在几十 Gbps 的流量里，快速且准确地发现异常</span>。
              </p>
              <p>
                这个站点是三个产品的门户，也是我的工程笔记本。产品页上的每一份手册都对应真实可部署的系统；
                博客里的每一篇长文，基本都来自某个凌晨两点还没定位到的 bug。
              </p>
              <p>
                我相信一件事：<span className="text-fg">安全产品的竞争力不在功能列表，而在「不误报、不丢包、不挡业务」这三件朴素的事上。</span>
              </p>
            </div>

            <div className="mt-8 flex flex-wrap gap-3" id="contact">
              <a href="mailto:hi@0xlab.dev" className="btn btn-primary">
                <MailIcon className="h-4 w-4" />
                hi@0xlab.dev
              </a>
              <a href="https://github.com" target="_blank" rel="noreferrer" className="btn">
                <GithubIcon className="h-4 w-4" />
                GitHub
              </a>
            </div>
          </div>

          <div className="card p-6">
            <div className="grid h-16 w-16 place-items-center rounded-2xl border border-brand/30 bg-brand/10">
              <span className="mono text-xl font-bold text-brand">PW</span>
            </div>
            <div className="mt-4 text-[15px] font-semibold text-fg">Packetwright</div>
            <div className="mono mt-1 text-[11.5px] tracking-[0.12em] text-faint">
              SECURITY ENGINEER
            </div>
            <div className="mt-5 space-y-2.5 border-t border-line pt-5 text-[12.5px]">
              {[
                ["所在地", "中国 · 杭州"],
                ["方向", "流量安全 / 数据面"],
                ["状态", "接受技术合作与咨询"],
                ["时区", "UTC+8"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between">
                  <span className="text-faint">{k}</span>
                  <span className="text-dim">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 技能 */}
        <section className="border-t border-line py-14">
          <div className="flex items-end justify-between">
            <h2 className="text-[24px] font-semibold tracking-tight text-fg">技术栈</h2>
            <span className="mono text-[11px] text-faint">DAILY DRIVERS</span>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SKILLS.map((s) => (
              <div key={s.group} className="card p-5">
                <div className="mono text-[10.5px] tracking-[0.16em] text-brand/80">
                  {s.group.toUpperCase()}
                </div>
                <ul className="mt-3 space-y-2">
                  {s.items.map((i) => (
                    <li key={i} className="flex items-start gap-2 text-[12.5px] leading-5 text-dim">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-sm bg-brand/70" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* 经历 */}
        <section className="border-t border-line py-14">
          <h2 className="text-[24px] font-semibold tracking-tight text-fg">一些经历</h2>
          <div className="mt-8 space-y-0">
            {TIMELINE.map((t, i) => (
              <div
                key={t.year}
                className={`grid gap-3 border-l border-line py-6 pl-6 sm:grid-cols-[180px_1fr] sm:gap-8 ${
                  i === TIMELINE.length - 1 ? "pb-0" : ""
                }`}
              >
                <div className="relative">
                  <span className="absolute -left-[27px] top-1.5 h-2 w-2 rounded-full border border-brand/60 bg-ink" />
                  <span className="mono text-[11.5px] tracking-[0.08em] text-faint">{t.year}</span>
                </div>
                <div>
                  <h3 className="text-[15px] font-medium text-fg">{t.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-7 text-dim">{t.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 本站选型 */}
        <section className="border-t border-line py-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-fg">这个站点是怎么搭的</h2>
              <p className="mt-2 max-w-2xl text-[13.5px] leading-7 text-dim">
                一个人维护，所以原则是「少一个进程、少一套配置就少一个故障点」。下面是完整选型和理由。
              </p>
            </div>
            <span className="mono text-[11px] text-faint">SINGLE PROCESS · ONE DB</span>
          </div>

          <div className="mt-8 overflow-hidden rounded-xl border border-line">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-white/[0.035]">
                  <th className="px-5 py-3 text-[11px] font-medium tracking-[0.12em] text-faint">层</th>
                  <th className="px-5 py-3 text-[11px] font-medium tracking-[0.12em] text-faint">选型</th>
                  <th className="px-5 py-3 text-[11px] font-medium tracking-[0.12em] text-faint">为什么</th>
                </tr>
              </thead>
              <tbody>
                {STACK.map((s) => (
                  <tr key={s.layer} className="border-t border-line align-top">
                    <td className="whitespace-nowrap px-5 py-4 text-[12.5px] text-dim">{s.layer}</td>
                    <td className="mono px-5 py-4 text-[12px] leading-6 text-brand">{s.choice}</td>
                    <td className="px-5 py-4 text-[12.5px] leading-6 text-faint">{s.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-6 text-[12.5px] leading-7 text-faint">
            部署建议：Vercel（Node runtime）或任意一台 2C4G 的 VPS + Docker + PostgreSQL。
            如果只是个人展示，SQLite 单文件也能跑得很好。
          </p>
        </section>

        {/* 联系 CTA */}
        <section className="pb-8">
          <div className="card relative overflow-hidden p-8 sm:p-10">
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 glow-cyan blur-2xl" />
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <h2 className="text-[22px] font-semibold tracking-tight text-fg">
                  有场景想聊聊？或者在踩同一个坑？
                </h2>
                <p className="mt-2 max-w-xl text-[13.5px] leading-7 text-dim">
                  私有化部署、规则定制、数据面性能调优，或者只是想讨论一下 NDR 该怎么落地，都欢迎来信。
                </p>
              </div>
              <div className="flex gap-3">
                <a href="mailto:hi@0xlab.dev" className="btn btn-primary">
                  <MailIcon className="h-4 w-4" />
                  发邮件
                </a>
                <Link href="/blog" className="btn">
                  先看看博客
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
