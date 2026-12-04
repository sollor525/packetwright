import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn, isAuthed, adminConfigured } from "@/lib/auth";

/** 显示管理员登录入口及配置提示，已有会话时直接进入后台。 */
export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; expired?: string }>;
}) {
    if (await isAuthed()) redirect("/admin");
    const sp = await searchParams;

    /** 验证提交的口令，成功时设置会话，失败时回到登录提示。 */
    async function submit(formData: FormData) {
        "use server";
        const ok = await signIn(String(formData.get("password") || ""));
        redirect(ok ? "/admin" : "/admin/login?error=1");
    }

    return (
        <div className="relative grid min-h-screen place-items-center px-6">
            <div className="pointer-events-none absolute inset-0 grid-lines opacity-60" />
            <div className="pointer-events-none absolute left-1/2 top-1/4 h-72 w-[520px] -translate-x-1/2 glow-cyan blur-3xl" />

            <div className="relative w-full max-w-[380px]">
                <div className="mb-6 flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-brand/30 bg-brand/10">
                        <span className="mono text-[13px] font-bold text-brand">PW</span>
                    </span>
                    <span className="mono text-[13px] font-semibold tracking-[0.18em]">PACKETWRIGHT</span>
                    <span className="tag ml-auto">ADMIN</span>
                </div>

                <div className="card p-6">
                    <h1 className="text-[19px] font-semibold text-fg">登录后台</h1>
                    <p className="mt-1.5 text-[12.5px] leading-6 text-[#8b9bb4]">
                        用于维护产品、手册、界面截图与博客文章。
                    </p>

                    <form action={submit} className="mt-6 space-y-4">
                        <label className="block">
                            <span className="mono block text-[10.5px] tracking-[0.14em] text-faint">
                                后台口令
                            </span>
                            <input
                                type="password"
                                name="password"
                                autoComplete="current-password"
                                required
                                placeholder="••••••••"
                                className="mt-1.5 w-full rounded-lg border border-line-2 bg-[#080e19] px-3 py-2.5 text-[13px] text-fg outline-none transition-colors placeholder:text-[#42536b] focus:border-brand/60"
                            />
                        </label>

                        {sp?.expired && !sp?.error && (
                            <p className="rounded-lg border border-[#4d3a1c] bg-[#2b2110] px-3 py-2 text-[12px] text-[#ffb84d]">
                                登录状态已过期（12 小时），请重新输入口令。
                            </p>
                        )}

                        {sp?.error && (
                            <p className="rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-3 py-2 text-[12px] text-[#ff8a9b]">
                                口令不正确，请重试。
                            </p>
                        )}

                        <button type="submit" className="btn btn-primary w-full">
                            进入控制台
                        </button>
                    </form>

                    <p className="mono mt-5 border-t border-line pt-4 text-[10.5px] leading-5 text-[#42536b]">
                        {adminConfigured()
                            ? "使用站点管理员设置的口令。"
                            : "请在服务器设置 ADMIN_PASSWORD 和至少 32 字节的 SESSION_SECRET，然后重启站点。"}
                    </p>
                </div>

                <Link
                    href="/"
                    className="mt-5 flex items-center justify-center gap-1.5 text-[12px] text-[#64748b] hover:text-brand"
                >
                    ← 返回站点首页
                </Link>
            </div>
        </div>
    );
}
