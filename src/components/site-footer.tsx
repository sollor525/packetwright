import Link from "next/link";
import { MailIcon } from "@/components/icons";
import { SITE_EMAIL, SITE_NAME, SITE_TAGLINE } from "@/lib/site";

const COLUMNS = [
    {
        title: "内容",
        links: [
            { href: "/projects", label: "项目" },
            { href: "/blog", label: "技术笔记" },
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

/** 提供项目、技术笔记、后台入口与联系邮箱，四栏等宽排布。 */
export default function SiteFooter() {
    return (
        <footer className="mt-16 border-t border-line">
            <div className="reading-shell py-14">
                <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1.2fr]">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-brand/10 ring-1 ring-brand/25">
                                <span className="mono text-[12px] font-bold tracking-tight text-brand">PW</span>
                            </span>
                            <span className="mono text-[12.5px] font-semibold tracking-[0.16em]">
                                {SITE_NAME.toUpperCase()}
                            </span>
                        </div>
                        <p className="mt-4 max-w-xs text-[13px] leading-7 text-dim">{SITE_TAGLINE}</p>
                    </div>

                    {COLUMNS.map((col) => (
                        <div key={col.title}>
                            <div className="text-[11px] font-medium tracking-[0.12em] text-faint">
                                {col.title}
                            </div>
                            <ul className="mt-4 space-y-2.5 text-[13px] text-dim">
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
                        <div className="text-[11px] font-medium tracking-[0.12em] text-faint">联系</div>
                        <p className="mt-4 text-[13px] leading-7 text-dim">对某个项目或文章有疑问，欢迎直接发邮件。</p>
                        <a
                            href={`mailto:${SITE_EMAIL}`}
                            className="mt-2.5 inline-flex items-center gap-2 text-[13px] text-brand transition-opacity hover:opacity-80"
                        >
                            <MailIcon className="h-3.5 w-3.5" />
                            {SITE_EMAIL}
                        </a>
                    </div>
                </div>

                <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[11.5px] text-faint md:flex-row md:items-center">
                    <span>
                        © {new Date().getFullYear()} {SITE_NAME} · 保留所有权利
                    </span>
                    <span className="mono tracking-[0.08em]">NDR · API 安全监测 · IPS</span>
                </div>
            </div>
        </footer>
    );
}
