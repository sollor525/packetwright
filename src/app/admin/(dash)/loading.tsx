/** 后台页面切换骨架，避免点击后长时间没有任何反馈。 */
export default function AdminLoading() {
    return (
        <div className="space-y-5" aria-busy="true" aria-live="polite">
            <div className="h-6 w-40 rounded bg-white/[0.06]" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-[104px] animate-pulse rounded-xl border border-line bg-white/[0.02]" />
                ))}
            </div>
            {[0, 1].map((i) => (
                <div key={i} className="space-y-2 rounded-xl border border-line bg-white/[0.02] p-5">
                    <div className="h-4 w-24 rounded bg-white/[0.07]" />
                    {[0, 1, 2, 3].map((j) => (
                        <div key={j} className="h-11 animate-pulse rounded-lg bg-white/[0.03]" />
                    ))}
                </div>
            ))}
        </div>
    );
}
