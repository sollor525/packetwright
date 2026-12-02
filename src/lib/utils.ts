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

export function fmtDate(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(
    date.getDate()
  ).padStart(2, "0")}`;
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

/** 后台编辑用：日期 -> yyyy-MM-dd */
export function toDateInput(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export const ACCENTS: Record<string, { text: string; ring: string; glow: string; dot: string }> = {
  cyan: { text: "#2ee6c8", ring: "rgba(46,230,200,0.35)", glow: "rgba(46,230,200,0.14)", dot: "#2ee6c8" },
  violet: { text: "#8b9cff", ring: "rgba(124,140,255,0.35)", glow: "rgba(124,140,255,0.14)", dot: "#8b9cff" },
  amber: { text: "#ffb84d", ring: "rgba(255,184,77,0.35)", glow: "rgba(255,184,77,0.14)", dot: "#ffb84d" },
  rose: { text: "#ff8a9b", ring: "rgba(255,107,129,0.35)", glow: "rgba(255,107,129,0.14)", dot: "#ff8a9b" },
};

export function accent(name?: string | null) {
  return ACCENTS[name || "cyan"] || ACCENTS.cyan;
}
