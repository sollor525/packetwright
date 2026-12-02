import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  experimental: {
    serverActions: {
      // 导入整篇 HTML 报告时正文可能较大
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
