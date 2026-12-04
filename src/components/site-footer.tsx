import Link from "next/link";
import { MailIcon } from "@/components/icons";
import { SITE_EMAIL, SITE_NAME, SITE_TAGLINE } from "@/lib/site";

const COLUMNS = [
    {
        title: "内容",
        links: [
            { href: "/products", label: "产品介绍" },
            { href: "/blog", label: "技术博客" },
            { href: "/about", label: "关于本站" },
        ],
    },
    {
        title: "入口",
        links: [
            { href: "/admin", label: "后台管理" },
            { href: "/about#contact", label: "联系作者" },
        ],
    },
];

/** 提供产品、博客、后台入口与联系邮箱，四栏等宽排布。 */
export default function SiteFooter() {
    return (
        <footer className="relative mt-20 border-t border-line bg-ink-2/40">
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -bottom-44 left-1/2 h-80 w-[760px] -translate-x-1/2 glow-cyan blur-3xl" />
            </div>
            <div className="shell relative py-14">
                <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.2fr]">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <span className="grid h-8 w-8 place-items-center rounded-lg border border-brand/30 bg-brand/10">
                                <span className="mono text-[13px] font-bold text-brand">PW</span>
                            </span>
                            <span className="mono text-[13px] font-semibold tracking-[0.18em]">
                                PACKETWRIGHT
                            </span>
                        </div>
                        <p className="mt-4 max-w-xs text-[13.5px] leading-7 text-dim">{SITE_TAGLINE}</p>
                    </div>

                    {COLUMNS.map((col) => (
                        <div key={col.title}>
                            <div className="mono text-[11px] tracking-[0.2em] text-faint">{col.title}</div>
                            <ul className="mt-4 space-y-2.5 text-[13.5px] text-dim">
                                {col.links.map((item) => (
                                    <li key={item.href}>
                                        <Link href={item.href} className="transition-colors hover:text-brand">
                                            {item.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}

                    <div>
                        <div className="mono text-[11px] tracking-[0.2em] text-faint">联系</div>
                        <p className="mt-4 text-[13.5px] leading-7 text-dim">有疑问欢迎直接发邮件。</p>                        <a
                            href={`mailto:${SITE_EMAIL}`}
                            className="mt-3 inline-flex items-center gap-2 text-[13.5px] text-brand transition-opacity hover:opacity-80"
                        >
                            <MailIcon className="h-4 w-4" />
                            {SITE_EMAIL}
                        </a>
                    </div>
                </div>

                <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[12px] text-faint md:flex-row md:items-center">
                    <span className="mono">
                        © {new Date().getFullYear()} {SITE_NAME.toUpperCase()} · 保留所有权利
                    </span>
                    <span className="mono">NDR · API 安全监测 · IPS</span>
                </div>
            </div>
        </footer>
    );
}
