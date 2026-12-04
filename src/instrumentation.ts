/** 常驻 Next.js 的 Node 进程每分钟检查到期备份；数据库租约防止多进程重复执行。 */
export async function register() {
    if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
    const state = globalThis as typeof globalThis & { packetwrightScheduler?: NodeJS.Timeout };
    if (state.packetwrightScheduler) return;
    const { runScheduled } = await import("./lib/library/backup");
    const tick = () => runScheduled().catch((error) => console.error("定时备份检查失败", error));
    state.packetwrightScheduler = setInterval(tick, 60000);
    state.packetwrightScheduler.unref();
}
