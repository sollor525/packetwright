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

                <div className="mt-8">
                    <AdminNav />
                </div>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center gap-3 px-5 py-3 lg:px-8">
                        <Link href="/admin" className="mono text-[12px] tracking-[0.14em] text-fg lg:hidden">
                            PACKETWRIGHT
                        </Link>
                        <span className="hidden text-[12.5px] text-faint lg:block">内容管理</span>
                        <div className="ml-auto flex items-center gap-4 text-sm">
                            <Link href="/" target="_blank" rel="noreferrer" className="py-2 text-brand">
                                查看前台 ↗
                            </Link>
                            <form action={logout}>
                                <button type="submit" className="cursor-pointer py-2 text-dim hover:text-fg">
                                    退出登录
                                </button>
                            </form>
                        </div>
                    </div>
                    <div className="px-5 pb-2 lg:hidden">
                        <AdminNav mobile />
                    </div>
                </header>
                <main className="mx-auto w-full max-w-[1120px] px-5 py-6 lg:px-8 lg:py-8">{children}</main>
            </div>
        </div>
    );
}
