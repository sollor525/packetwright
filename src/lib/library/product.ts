import type { Product } from "@prisma/client";
import { parseFeatures } from "../utils";

/** 产品的公开介绍和离线资料共用这些展示字段，内部演示地址支持站内路径。 */
export function productOverview(product: Product) {
    /** 仅向读者展示可用的网页或本站路径，过滤旧模板中的示例域名。 */
    function link(value: string) {
        try {
            const url = new URL(value, "https://packetwright.invalid");
            return value &&
                ["http:", "https:"].includes(url.protocol) &&
                !/(^|\.)example\.(com|org|net)$/i.test(url.hostname) &&
                (/^https?:\/\//i.test(value) || /^\/(?![\/\\])/.test(value))
                ? value
                : "";
        } catch {
            return "";
        }
    }
    return {
        category: product.category,
        tagline: product.tagline,
        summary: product.summary,
        features: parseFeatures(product.features),
        details: [
            ["英文名", product.enName],
            ["版本", product.version],
            ["产品状态", product.status],
            ["使用的技术", product.stack],
        ].filter(([, value]) => value),
        demo: link(product.demoUrl),
        repo: link(product.repoUrl),
    };
}
