import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE_NAME = "lab_session";
const MAX_AGE = 60 * 60 * 12; // 12 小时

/** 正式站点只接受管理员实际配置的口令和密钥，避免公开模板可用于读取备份。 */
export function adminConfigured() {
    if (process.env.NODE_ENV !== "production") return true;
    const password = process.env.ADMIN_PASSWORD || "";
    const key = process.env.SESSION_SECRET || "";
    return (
        !!password &&
        !["admin123", "change-me-please"].includes(password) &&
        Buffer.byteLength(key) >= 32 &&
        !["change-me-to-a-random-32-byte-string", "dev-only-secret-change-me-please-32bytes"].includes(key)
    );
}

/** 签名只在配置检查通过后执行；本地开发沿用既有会话约定。 */
function sign(payload: string) {
    return crypto
        .createHmac("sha256", process.env.SESSION_SECRET || "dev-only-secret-change-me-please-32bytes")
        .update(payload)
        .digest("hex");
}

/** 校验密码并写入签名 cookie */
export async function signIn(password: string) {
    if (!adminConfigured()) return false;
    const expected = process.env.ADMIN_PASSWORD || "admin123";
    const a = Buffer.from(password || "");
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const exp = Date.now() + MAX_AGE * 1000;
    const payload = `admin.${exp}`;
    const token = `${payload}.${sign(payload)}`;
    // 只有真的走 HTTPS 才加 secure，否则用 IP:端口 以生产模式自测时会登录不进去。
    // Nginx 反代需带上 X-Forwarded-Proto $scheme。
    const h = await headers();
    const isHttps = (h.get("x-forwarded-proto") ?? "http").split(",")[0].trim() === "https";
    const jar = await cookies();
    jar.set(COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: MAX_AGE,
        secure: isHttps,
    });
    return true;
}

/** 删除当前浏览器中的管理员会话。 */
export async function signOut() {
    const jar = await cookies();
    jar.delete(COOKIE_NAME);
}

/** 验证签名、过期时间和角色，畸形或过期的会话统一返回未登录。 */
export async function isAuthed() {
    if (!adminConfigured()) return false;
    const jar = await cookies();
    const token = jar.get(COOKIE_NAME)?.value;
    if (!token) return false;
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [role, exp, sig] = parts;
    const expected = sign(`${role}.${exp}`);
    if (!/^[a-f0-9]{64}$/.test(sig) || !/^\d+$/.test(exp)) return false;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
    if (Number(exp) < Date.now()) return false;
    return role === "admin";
}

/** 后台页面或写操作缺少登录会话时转到登录页。 */
export async function requireAuth() {
    // 会话过期时直接回登录页，不要抛异常——那样用户只会看到一页
    // “An error occurred in the Server Components render”，不知道发生了什么。
    if (!(await isAuthed())) {
        redirect("/admin/login?expired=1");
    }
}
