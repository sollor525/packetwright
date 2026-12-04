import SiteHeader from "@/components/site-header";
import SiteFooter from "@/components/site-footer";

/** 公开页面统一外壳：页头固定在顶部，内容不足一屏时页脚也贴在底部。 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
