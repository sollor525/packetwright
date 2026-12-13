"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
    { href: "/admin", label: "内容概览", exact: true },
    { href: "/admin/products/new", label: "新建项目" },
    { href: "/admin/posts/new", label: "新建文章" },
    { href: "/admin/posts/import", label: "导入文档" },
    { href: "/admin/links", label: "链接检查" },
    { href: "/admin/maintenance", label: "备份与导出" },
];

/** 后台导航：标记当前页，手机端横向排列，避免侧栏被折叠后无处可点。 */
export default function AdminNav({ mobile = false }: { mobile?: boolean }) {
    const pathname = usePathname() || "";

    const isActive = (href: string, exact?: boolean) =>
        exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");

    if (mobile) {
        return (
            <nav className="flex flex-wrap gap-1.5" aria-label="后台导航">
                {ITEMS.map((item) => {
                    const active = isActive(item.href, item.exact);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] transition-colors ${
                                active
                                    ? "bg-white/[0.07] text-fg"
                                    : "text-dim hover:bg-white/[0.04] hover:text-fg"
                            }`}
                        >
                            {item.label}
                        </Link>
                    );
                })}
            </nav>
        );
    }

    return (
        <nav className="space-y-1" aria-label="后台导航">
            {ITEMS.map((item) => {
                const active = isActive(item.href, item.exact);
                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex items-center rounded-lg px-3 py-2 text-[13px] transition-colors ${
                            active
                                ? "bg-white/[0.06] text-fg"
                                : "text-dim hover:bg-white/[0.035] hover:text-fg"
                        }`}
                    >
                        {active && (
                            <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-brand" />
                        )}
                        {item.label}
                    </Link>
                );
            })}
        </nav>
    );
}
