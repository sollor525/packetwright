import type { Metadata } from "next";
import "./globals.css";
import "./discovery.css";

export const metadata: Metadata = {
    title: {
        default: "Packetwright · 个人项目与技术笔记",
        template: "%s · Packetwright",
    },
    description: "网络数据面与安全方向的个人项目，以及做这些项目时留下的实测记录与排查过程。",
    keywords: ["NDR", "API 安全", "IPS", "VPP", "AF_XDP", "DPDK", "eBPF", "流量分析"],
    authors: [{ name: "Packetwright" }],
    openGraph: {
        title: "Packetwright · 个人项目与技术笔记",
        description: "自己做的网络与安全项目，以及相关的技术笔记。",
        type: "website",
    },
};

/** 为所有前后台页面设置中文文档语言和基础布局。 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="zh-CN" data-scroll-behavior="smooth">
            <body className="min-h-screen antialiased">{children}</body>
        </html>
    );
}
