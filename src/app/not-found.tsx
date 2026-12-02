import Link from "next/link";

export default function NotFound() {
  return (
    <div className="relative grid min-h-[70vh] place-items-center px-6">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-50" />
      <div className="relative text-center">
        <div className="mono text-[11px] tracking-[0.24em] text-brand">404 · NOT FOUND</div>
        <h1 className="mt-4 text-[40px] font-semibold tracking-tight text-fg">这条链路没有响应</h1>
        <p className="mx-auto mt-3 max-w-md text-[13.5px] leading-7 text-dim">
          你要找的页面可能已经下线，或者从来没存在过。
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/" className="btn btn-primary">返回首页</Link>
          <Link href="/products" className="btn">看看产品</Link>
        </div>
      </div>
    </div>
  );
}
