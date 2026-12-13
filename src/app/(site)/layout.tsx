import SiteHeader from "@/components/site-header";
import SiteFooter from "@/components/site-footer";

/** 公开页面共用正文入口，便于键盘用户跳过重复导航。 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main id="main-content" tabIndex={-1} className="flex-1">
                {children}
            </main>
            <SiteFooter />
        </div>
    );
}
