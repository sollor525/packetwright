import { prisma } from "@/lib/db";
import { isPublicImage } from "./public-images";

/**
 * 记住某张配图是否可公开读取。
 *
 * 判断一张图是否公开需要扫描产品、手册、文章的正文，单张就要几次全表查询。
 * 一个产品页常带多张截图，若每张都重新判断，页面会明显变慢。
 * 这里按“来源地址 + 图片编号”记住结论一小段时间，发布、撤回或删除时清空。
 */
const TTL = 60_000;

type Entry = { ok: boolean; at: number };

const store = globalThis as typeof globalThis & {
    __packetwrightImageAccess?: Map<string, Entry>;
};

const cache = (store.__packetwrightImageAccess ??= new Map<string, Entry>());

/** 读取图片的公开状态，优先使用一分钟内的判断结果。 */
export async function publicImageCached(id: string, origin: string) {
    const key = origin + "|" + id;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return hit.ok;

    const ok = await isPublicImage(prisma, id, origin);
    cache.set(key, { ok, at: Date.now() });

    // 数量有限，超过上限时先丢掉过期项，避免长期运行内存上涨
    if (cache.size > 800) {
        const now = Date.now();
        for (const [k, v] of cache) if (now - v.at >= TTL) cache.delete(k);
        if (cache.size > 800) cache.clear();
    }
    return ok;
}

/** 内容发布、撤回或删除后立即作废旧判断。 */
export function clearImageAccess() {
    cache.clear();
}
