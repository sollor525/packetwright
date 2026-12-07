/** 页面切换时的骨架：让点击后立刻有反馈，而不是停在旧页面等待。 */
export default function SiteLoading() {
    return (
        <div className="shell page-backdrop pt-14 pb-16" aria-busy="true" aria-live="polite">
            <div className="h-3 w-40 rounded-full bg-white/[0.06]" />
            <div className="mt-6 h-10 w-[min(560px,80%)] rounded-lg bg-white/[0.05]" />
            <div className="mt-4 h-4 w-[min(680px,90%)] rounded bg-white/[0.03]" />
            <div className="mt-4 h-4 w-[min(520px,75%)] rounded bg-white/[0.03]" />

            <div className="mt-12 grid gap-4 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="card h-[168px] animate-pulse p-6" />
                ))}
            </div>

            <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="card h-[280px] animate-pulse" />
                ))}
            </div>
        </div>
    );
}
