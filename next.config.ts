import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    images: { unoptimized: true },
    serverExternalPackages: ["cheerio", "sanitize-html", "tar-stream", "yauzl"],
    experimental: {
        serverActions: {
            // 导入整篇 HTML 报告时正文可能较大
            bodySizeLimit: "20mb",
        },
    },
};

export default nextConfig;
