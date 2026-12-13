"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
    { href: "/projects", label: "项目" },
    { href: "/blog", label: "技术笔记" },
    { href: "/about", label: "关于我" },
];

/** 公开站点使用同一组导航，小屏幕把三个入口移到下一行，键盘和触摸都能直接访问。 */
export default function SiteHeader() {
    const pathname = usePathname();
    return (
        <header className="site-masthead">
            <a className="skip-content" href="#main-content">
                跳到正文
            </a>
            <div className="reading-shell masthead-inner">
                <Link href="/" className="wordmark" aria-label="Packetwright 首页">
                    <span className="wordmark-symbol" aria-hidden="true">
                        PW
                    </span>
                    <span>Packetwright</span>
                </Link>
                <nav className="masthead-nav" aria-label="主导航">
                    {navigation.map(({ href, label }) => (
                        <Link
                            key={href}
                            href={href}
                            aria-current={
                                pathname === href
                                    ? "page"
                                    : pathname?.startsWith(href + "/")
                                      ? "location"
                                      : undefined
                            }
                        >
                            {label}
                        </Link>
                    ))}
                </nav>
                <Link className="masthead-contact" href="/about#contact">
                    联系作者
                </Link>
            </div>
        </header>
    );
}
