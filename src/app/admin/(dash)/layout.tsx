import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { logout } from "@/app/admin/actions";

/** 所有管理页面共用会话校验和站内维护导航。 */
export default async function DashLayout({ children }: { children: React.ReactNode }) {
    if (!(await isAuthed())) redirect("/admin/login");

    return (
        <div className="mx-auto flex min-h-screen w-full max-w-[1440px]">
            <aside className="hidden w-[220px] shrink-0 flex-col border-r border-line bg-[#070c16] px-4 py-6 lg:flex">
                <Link href="/admin" className="flex items-center gap-2.5 px-1">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-brand/30 bg-brand/10">
                        <span className="mono text-[13px] font-bold text-brand">PW</span>
                    </span>
                    <span className="flex flex-col leading-none">
                        <span className="mono text-[12px] font-semibold tracking-[0.16em] text-fg">
                            PACKETWRIGHT
                        </span>
                        <span className="mt-1 text-[9.5px] tracking-[0.12em] text-faint">CONSOLE</span>
                    </span>
                </Link>

                <nav className="mt-8 space-y-1">
                    {[
                        { href: "/admin", label: "概览" },
                        { href: "/admin/products/new", label: "新建产品" },
                        { href: "/admin/posts/new", label: "新建文章" },
                        { href: "/admin/posts/import", label: "导入文档" },
                        { href: "/admin/maintenance", label: "备份与导出" },
                    ].map((i) => (
                        <Link
                            key={i.href}
                            href={i.href}
                            className="block rounded-lg px-3 py-2 text-[12.5px] text-dim transition-colors hover:bg-white/[0.04] hover:text-fg"
                        >
                            {i.label}
                        </Link>
                    ))}
                </nav>

                <div className="mono mt-8 px-3 text-[9.5px] tracking-[0.14em] text-[#42536b]">SITE</div>
                <div className="mt-2 space-y-1">
                    <Link
                        href="/"
                        target="_blank"
                        className="block rounded-lg px-3 py-2 text-[12.5px] text-dim hover:bg-white/[0.04] hover:text-fg"
                    >
                        查看前台 ↗
                    </Link>
                    <form action={logout}>
                        <button
                            type="submit"
                            className="w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[#ff8a9b] hover:bg-[#3a1d24]/60"
                        >
                            退出登录
                        </button>
                    </form>
                </div>

                <div className="mt-auto pt-10">
                    <div className="rounded-lg border border-line bg-white/[0.02] p-3">
                        <div className="flex items-center gap-1.5">
                            <span className="live-dot" />
                            <span className="mono text-[9.5px] tracking-[0.12em] text-faint">SESSION</span>
                        </div>
                        <p className="mt-2 text-[10.5px] leading-5 text-[#64748b]">
                            签名 Cookie · 12 小时过期
                        </p>
                    </div>
                </div>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-6 py-4 lg:px-8">
                    <div className="lg:hidden">
                        <Link href="/admin" className="mono text-[12px] tracking-[0.16em] text-fg">
                            PACKETWRIGHT CONSOLE
                        </Link>
                    </div>
                    <div className="hidden lg:block">
                        <span className="mono text-[10.5px] tracking-[0.14em] text-faint">
                            CONTENT MANAGEMENT
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Link className="btn lg:hidden" href="/admin/maintenance">
                            备份与导出
                        </Link>
                        <Link
                            href="/admin/products/new"
                            className="rounded-lg border border-line-2 px-3 py-1.5 text-[12px] text-dim hover:text-fg"
                        >
                            新建产品
                        </Link>
                        <Link
                            href="/admin/posts/import"
                            className="rounded-lg border border-line-2 px-3 py-1.5 text-[12px] text-dim hover:text-fg"
                        >
                            导入文档
                        </Link>
                        <Link href="/admin/posts/new" className="btn btn-primary !h-8 !px-3 !text-[12px]">
                            写文章
                        </Link>
                    </div>
                </header>
                <div className="px-6 py-7 lg:px-8">{children}</div>
            </div>
        </div>
    );
}
