import Link from "next/link";

/** 提供产品、博客和维护入口。 */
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
                            <span className="mono text-[13px] font-semibold tracking-[0.18em]">
                                PACKETWRIGHT
                            </span>
                        </div>
                        <p className="mt-4 max-w-sm text-[13.5px] leading-7 text-dim">
                            网络安全产品介绍、使用手册与博客。
                        </p>
                    </div>

                    <div>
                        <div className="mono text-[11px] tracking-[0.2em] text-faint">站内导航</div>
                        <ul className="mt-4 space-y-2.5 text-[13.5px] text-dim">
                            <li>
                                <Link href="/products" className="hover:text-brand">
                                    产品介绍
                                </Link>
                            </li>
                            <li>
                                <Link href="/blog" className="hover:text-brand">
                                    博客
                                </Link>
                            </li>
                            <li>
                                <Link href="/about" className="hover:text-brand">
                                    关于本站
                                </Link>
                            </li>
                            <li>
                                <Link href="/admin" className="hover:text-brand">
                                    后台管理
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[12px] text-faint md:flex-row md:items-center">
                    <span className="mono">© {new Date().getFullYear()} PACKETWRIGHT · 保留所有权利</span>
                </div>
            </div>
        </footer>
    );
}
