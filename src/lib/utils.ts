export type Feature = { title: string; desc: string };

export function parseFeatures(raw: string | null | undefined): Feature[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((x) => x && typeof x === "object")
      .map((x) => ({ title: String(x.title ?? ""), desc: String(x.desc ?? "") }))
      .filter((x) => x.title);
  } catch {
    return [];
  }
}

export function parseTags(raw: string | null | undefined): string[] {  return (raw || "")
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** 访客和编辑使用同一个发布日期，展示为年、月、日。 */
export function fmtDate(d: Date | string) {
    return toDateInput(d).replaceAll("-", ".");
}

/** 只显示年月，用于首页「最近更新」这类不关心具体日子的位置。 */
export function fmtMonth(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** 后台编辑用：把 features JSON 转成「标题 | 描述」多行文本 */
export function featuresToLines(raw: string): string {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return "";
    return arr
      .map((f: { title?: string; desc?: string }) => `${f.title ?? ""} | ${f.desc ?? ""}`)
      .join("\n");
  } catch {
    return "";
  }
}

/** 日期控件按 UTC 日期存入数据库，读回时使用同一历日，避免每次保存向前偏移。 */
export function toDateInput(d: Date | string) {
    const date = typeof d === "string" ? new Date(d) : d;
    return date.toISOString().slice(0, 10);
}

export const ACCENTS: Record<string, { text: string; ring: string; glow: string; dot: string }> = {
  cyan: { text: "#2fd4b4", ring: "rgba(47,212,180,0.32)", glow: "rgba(47,212,180,0.13)", dot: "#2fd4b4" },
  violet: { text: "#8494ff", ring: "rgba(132,148,255,0.32)", glow: "rgba(132,148,255,0.13)", dot: "#8494ff" },
  amber: { text: "#f5b25c", ring: "rgba(245,178,92,0.32)", glow: "rgba(245,178,92,0.13)", dot: "#f5b25c" },
  rose: { text: "#ff8a9b", ring: "rgba(255,114,136,0.32)", glow: "rgba(255,114,136,0.13)", dot: "#ff8a9b" },
};

export function accent(name?: string | null) {
  return ACCENTS[name || "cyan"] || ACCENTS.cyan;
}
