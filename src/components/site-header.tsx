"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV = [
    { href: "/products", label: "产品" },
    { href: "/blog", label: "博客" },
    { href: "/about", label: "关于" },
];

/** 展示公开页面的导航，小屏菜单在换页后自动收起。 */
export default function SiteHeader() {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 8);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => setOpen(false), [pathname]);

    if (pathname?.startsWith("/admin")) return null;

    return (
        <header
            className={`sticky top-0 z-50 transition-colors duration-300 ${
                scrolled ? "border-b border-line bg-ink/80 backdrop-blur-xl" : "border-b border-transparent"
            }`}
        >
            <div className="shell flex h-16 items-center justify-between">
                <Link href="/" className="group flex items-center gap-2.5">
                    <span className="relative grid h-8 w-8 place-items-center rounded-lg border border-brand/30 bg-brand/10">
                        <span className="mono text-[13px] font-bold text-brand">PW</span>
                    </span>
                    <span className="flex flex-col leading-none">
                        <span className="mono text-[13px] font-semibold tracking-[0.18em] text-fg">
                            PACKETWRIGHT
                        </span>
                        <span className="mt-1 text-[10px] tracking-[0.14em] text-faint">
                            SECURITY ENGINEERING
                        </span>
                    </span>
                </Link>

                <nav className="hidden items-center gap-1 md:flex">
                    {NAV.map((item) => {
                        const active = pathname === item.href || pathname?.startsWith(item.href + "/");
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`relative rounded-lg px-3.5 py-2 text-[13.5px] transition-colors ${
                                    active ? "text-fg" : "text-dim hover:text-fg"
                                }`}
                            >
                                {item.label}
                                {active && (
                                    <span className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-brand/70" />
                                )}
                            </Link>
                        );
                    })}
                </nav>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        aria-label="菜单"
                        aria-expanded={open}
                        aria-controls="mobile-navigation"
                        onClick={() => setOpen((v) => !v)}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line-2 text-dim md:hidden"
                    >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
                            <path
                                d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"}
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                            />
                        </svg>
                    </button>
                </div>
            </div>

            {open && (
                <nav
                    id="mobile-navigation"
                    aria-label="手机导航"
                    className="border-t border-line bg-ink/95 backdrop-blur-xl md:hidden"
                >
                    <div className="shell flex flex-col py-2">
                        {NAV.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className="rounded-lg px-2 py-3 text-sm text-dim hover:bg-white/[0.04] hover:text-fg"
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                </nav>
            )}
        </header>
    );
}
