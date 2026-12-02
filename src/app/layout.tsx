import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Packetwright · 网络安全产品与技术博客",
    template: "%s · Packetwright",
  },
  description:
    "个人网络安全实验室：NDR 全流量检测、API 安全监测、IPS 入侵防御产品的设计与实现，以及 VPP / eBPF / 流量分析相关的工程笔记。",
  keywords: ["NDR", "API 安全", "IPS", "VPP", "eBPF", "网络安全", "流量分析"],
  authors: [{ name: "Packetwright" }],
  openGraph: {
    title: "Packetwright · 网络安全产品与技术博客",
    description: "NDR / API 安全监测 / IPS 产品与技术笔记",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
