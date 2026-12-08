import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { logout } from "@/app/admin/actions";
import AdminNav from "@/components/admin/nav";

/** 所有管理页面共用会话校验和站内维护导航。 */
export default async function DashLayout({ children }: { children: React.ReactNode }) {
    if (!(await isAuthed())) redirect("/admin/login");

    return (
        <div className="mx-auto flex min-h-screen w-full">
            <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 flex-col border-r border-line bg-ink-2/60 px-4 py-6 lg:flex">
                <Link href="/admin" className="flex items-center gap-2.5 px-1">
                    <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-brand/10 ring-1 ring-brand/25">
                        <span className="mono text-[12px] font-bold tracking-tight text-brand">PW</span>
                    </span>
                    <span className="flex flex-col leading-none">
                        <span className="mono text-[12px] font-semibold tracking-[0.14em] text-fg">
                            PACKETWRIGHT
                        </span>
                        <span className="mt-1 text-[9.5px] tracking-[0.12em] text-faint">内容管理</span>
                    </span>
                </Link>

                <div className="mt-8 text-[10px] font-medium tracking-[0.14em] text-faint">内容</div>
                <div className="mt-2.5">
                    <AdminNav />
                </div>

                <div className="mt-auto space-y-1 pt-8">
                    <Link
                        href="/"
                        target="_blank"
                        className="flex items-center justify-between rounded-lg px-3 py-2 text-[12.5px] text-dim transition-colors hover:bg-white/[0.035] hover:text-fg"
                    >
                        查看前台
                        <span className="text-[11px] text-faint">↗</span>
                    </Link>
                    <form action={logout}>
                        <button
                            type="submit"
                            className="w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[#ff8a9b] transition-colors hover:bg-[#3a1d24]/60"
                        >
                            退出登录
                        </button>
                    </form>
                    <div className="mt-3 flex items-center gap-1.5 px-3 text-[10px] text-faint">
                        <span className="live-dot" />
                        会话 12 小时后过期
                    </div>
                </div>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center gap-3 px-5 py-3 lg:px-8">
                        <Link href="/admin" className="mono text-[12px] tracking-[0.14em] text-fg lg:hidden">
                            PACKETWRIGHT
                        </Link>
                        <span className="hidden text-[12.5px] text-faint lg:block">内容管理</span>
                        <div className="ml-auto flex items-center gap-2">
                            <Link
                                href="/admin/products/new"
                                className="hidden rounded-lg border border-line-2 px-3 py-1.5 text-[12px] text-dim transition-colors hover:border-line-3 hover:text-fg sm:inline-flex"
                            >
                                新建项目
                            </Link>
                            <Link
                                href="/admin/posts/import"
                                className="hidden rounded-lg border border-line-2 px-3 py-1.5 text-[12px] text-dim transition-colors hover:border-line-3 hover:text-fg sm:inline-flex"
                            >
                                导入文档
                            </Link>
                            <Link href="/admin/posts/new" className="btn btn-primary !h-8 !px-3 !text-[12px]">
                                写文章
                            </Link>
                        </div>
                    </div>
                    <div className="px-5 pb-2 lg:hidden">
                        <AdminNav mobile />
                    </div>
                </header>
                <div className="mx-auto w-full max-w-[1120px] px-5 py-6 lg:px-8 lg:py-8">{children}</div>
            </div>
        </div>
    );
}
