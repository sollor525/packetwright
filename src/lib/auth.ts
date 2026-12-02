import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE_NAME = "lab_session";
const MAX_AGE = 60 * 60 * 12; // 12 小时

function secret() {
  return process.env.SESSION_SECRET || "dev-only-secret-change-me-please-32bytes";
}

function sign(payload: string) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("hex");
}

/** 校验密码并写入签名 cookie */
export async function signIn(password: string) {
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

export async function signOut() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function isAuthed() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, exp, sig] = parts;
  const expected = sign(`${role}.${exp}`);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  if (Number(exp) < Date.now()) return false;
  return role === "admin";
}

export async function requireAuth() {
  // 会话过期时直接回登录页，不要抛异常——那样用户只会看到一页
  // “An error occurred in the Server Components render”，不知道发生了什么。
  if (!(await isAuthed())) {
    redirect("/admin/login?expired=1");
  }
}
