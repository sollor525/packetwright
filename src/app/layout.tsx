import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
    title: {
        default: "Packetwright · 网络安全产品介绍",
        template: "%s · Packetwright",
    },
    description: "从实际问题出发，了解网络安全产品的用途、使用场景和相关手册。",
    keywords: ["NDR", "API 安全", "IPS", "VPP", "eBPF", "网络安全", "流量分析"],
    authors: [{ name: "Packetwright" }],
    openGraph: {
        title: "Packetwright · 网络安全产品介绍",
        description: "了解网络安全产品可以解决哪些问题，阅读产品手册与博客。",
        type: "website",
    },
};

/** 为所有前后台页面设置中文文档语言和基础布局。 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="zh-CN">
            <body className="min-h-screen antialiased">{children}</body>
        </html>
    );
}
