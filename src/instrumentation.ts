/** 只在常驻 Node 服务内启动一次备份时钟；构建和边缘运行时均不加载文件与数据库模块。 */
export async function register() {
    // 把导入放在可静态辨认的运行时分支内，开发构建也能剔除 Node 专用依赖。
    if (process.env.NEXT_RUNTIME === "nodejs") {
        if (process.env.NEXT_PHASE === "phase-production-build") return;
        const state = globalThis as typeof globalThis & { packetwrightScheduler?: NodeJS.Timeout };
        if (state.packetwrightScheduler) return;
        const { runScheduled } = await import("./lib/library/backup");
        const tick = () => runScheduled().catch((error) => console.error("定时备份检查失败", error));
        state.packetwrightScheduler = setInterval(tick, 60000);
        state.packetwrightScheduler.unref();
    }
}
