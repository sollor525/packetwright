/**
 * 文档导入：把 WorkBuddy 导出的 Markdown / HTML 文档转成博客正文。
 *
 * - Markdown：解析 YAML frontmatter、提取标题/摘要/标签/阅读时长
 * - HTML：抽出 <body> 内容与 <style>，把样式作用域限制在 .html-doc 内，
 *         并清掉 script / iframe / 事件属性等危险节点
 *
 * 全部是纯函数，服务端与浏览器端共用（导入页可以做本地预览）。
 */

export type DocFormat = "markdown" | "html";

export type DocMeta = {
  title: string;
  excerpt: string;
  tags: string[];
  slug: string;
  readMinutes: number;
};

export type ParsedDoc = DocMeta & {
  format: DocFormat;
  content: string;
  warnings: string[];
};

/* ------------------------------------------------------------------ */
/* 通用工具                                                            */
/* ------------------------------------------------------------------ */

export function slugify(input: string): string {
  return (input || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’'“”"`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
}

const GENERIC_FILE = /^(index|document|doc|main|readme|report|untitled|export|output|pasted|slides)/;

/** 从文件名拿 slug，只在文件名是像样的英文短名时才用 */
export function fileSlug(fileName: string): string {
  const base = (fileName || "").replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").trim();
  const slug = slugify(base);
  if (slug.length < 4 || !/^[a-z0-9][a-z0-9-]*$/.test(slug) || GENERIC_FILE.test(slug)) return "";
  return slug;
}

/** 中文按字、西文按词估算阅读时长 */export function estimateReadMinutes(text: string): number {
  const plain = text.replace(/<[^>]+>/g, " ");
  const cjk = (plain.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length;
  const words = (plain.replace(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g, " ").match(/[A-Za-z0-9_$#@.\-]+/g) || [])
    .length;
  const minutes = cjk / 300 + words / 200;
  return Math.max(1, Math.min(90, Math.round(minutes) || 1));
}

function clip(text: string, max = 150): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return t.slice(0, max).replace(/[，,、;；:：\s].{0,6}$/, "") + "…";
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function cleanText(html: string): string {
  return decodeEntities(stripTags(html)).replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------ */
/* 格式识别                                                            */
/* ------------------------------------------------------------------ */

function sniffFormat(raw: string): DocFormat {
  const head = raw.slice(0, 4000).toLowerCase();
  if (/^\s*<!doctype\s+html/.test(head)) return "html";
  if (/<html[\s>]/.test(head) || /<body[\s>]/.test(head)) return "html";
  const tags = head.match(/<\/?(div|section|article|main|header|h[1-6]|p|span|table|ul|style)[\s>]/g);
  return (tags?.length ?? 0) >= 4 ? "html" : "markdown";
}

export function detectFormat(fileName: string, raw: string): DocFormat {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  if (["html", "htm", "xhtml"].includes(ext)) return "html";
  if (["md", "markdown", "mdx"].includes(ext)) return "markdown";
  return sniffFormat(raw);
}

/* ------------------------------------------------------------------ */
/* Markdown                                                            */
/* ------------------------------------------------------------------ */

type FrontMatter = Record<string, string>;

function splitFrontMatter(raw: string): { front: FrontMatter; body: string } {
  const src = raw.replace(/^\uFEFF/, "");
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) return { front: {}, body: src };

  const front: FrontMatter = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim());
    if (!kv) continue;
    let value = kv[2].trim().replace(/^["']|["']$/g, "");
    if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
    if (value) front[kv[1].toLowerCase()] = value;
  }
  return { front, body: src.slice(m[0].length) };
}

function stripInlineMd(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`{1,3}([^`]*)`{1,3}/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*|__|~~|(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function firstParagraph(md: string): string {
  const lines = md.split(/\r?\n/);
  let buffer: string[] = [];
  let inFence = false;

  const isBlockStart = (l: string) =>
    /^\s{0,3}(#{1,6}\s|>|\||```|~~~|[-*+]\s|\d+[.)]\s|<|!\[)/.test(l);

  for (const line of lines) {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      inFence = !inFence;
      if (buffer.length) break;
      continue;
    }
    if (inFence) continue;
    const t = line.trim();
    if (!t) {
      if (buffer.length) break;
      continue;
    }
    if (!buffer.length && isBlockStart(line)) {
      continue;
    }
    buffer.push(t);
  }
  const text = stripInlineMd(buffer.join(" "));
  return text.length >= 8 ? text : "";
}

export function parseMarkdownDoc(raw: string): ParsedDoc {
  const { front, body } = splitFrontMatter(raw);
  let content = body.replace(/^\s+/, "");

  const h1 = /^[ \t]{0,3}#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(content);
  const h1Text = h1 ? stripInlineMd(h1[1]) : "";

  const title =
    front.title || front.name || front.subject || h1Text || clip(stripInlineMd(content.split(/\r?\n/)[0] || ""), 60) || "未命名文档";

  // 正文开头的 H1 就是标题时去掉，避免页面上重复出现
  if (h1 && h1Text && h1Text.replace(/\s/g, "") === title.replace(/\s/g, "")) {
    content = (content.slice(0, h1.index) + content.slice(h1.index + h1[0].length)).replace(/^\s+/, "");
  }

  const excerpt = front.excerpt || front.description || front.summary || clip(firstParagraph(content));

  const tagRaw = front.tags || front.keywords || front.categories || "";
  const tags = Array.from(
    new Set(
      tagRaw
        .split(/[,，;；、]/)
        .map((t) => t.replace(/^["'\s]+|["'\s]+$/g, ""))
        .filter(Boolean)
    )
  ).slice(0, 6);

  return {
    format: "markdown",
    title: clip(title, 120),
    excerpt,
    tags,
    slug: slugify(front.slug || title),
    readMinutes: estimateReadMinutes(content),
    content,
    warnings: [],
  };
}

/* ------------------------------------------------------------------ */
/* HTML：提取 + 净化                                                   */
/* ------------------------------------------------------------------ */

const DROP_BLOCKS = /<(script|iframe|object|embed|noscript)\b[\s\S]*?<\/\1>/gi;

function stripDangerous(html: string): string {
  let out = html;
  out = out.replace(DROP_BLOCKS, "");
  out = out.replace(/<script\b[^>]*\/?>/gi, "");
  out = out.replace(/<(link|meta|base)\b[^>]*>/gi, "");
  out = out.replace(/<(iframe|embed)\b[^>]*\/?>/gi, "");
  out = out.replace(/<\/?form\b[^>]*>/gi, "");
  // 事件属性
  out = out.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // 内联框架注入与 javascript: 协议
  out = out.replace(/\s(srcdoc|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  out = out.replace(
    /\s(href|src|xlink:href|action)\s*=\s*("[\s]*javascript:[^"]*"|'[\s]*javascript:[^']*'|javascript:[^\s>]+)/gi,
    ""
  );
  out = out.replace(/\s(href|src)\s*=\s*("[\s]*data:text\/html[^"]*"|'[\s]*data:text\/html[^']*')/gi, "");
  return out;
}

function extractMeta(html: string, name: string): string {
  const re = new RegExp(`<meta\\b[^>]*name=["']${name}["'][^>]*content=["']([^"']*)["'][^>]*>`, "i");
  const alt = new RegExp(`<meta\\b[^>]*content=["']([^"']*)["'][^>]*name=["']${name}["'][^>]*>`, "i");
  const m = re.exec(html) || alt.exec(html);
  return m ? decodeEntities(m[1]).trim() : "";
}

export function parseHtmlDoc(raw: string): ParsedDoc {
  const warnings: string[] = [];
  const src = raw.replace(/^\uFEFF/, "");

  let titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(src);
  const titleText = titleTag ? cleanText(titleTag[1]) : "";
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(src);
  const h1Text = h1 ? cleanText(h1[1]) : "";
  // 片段式 HTML 常常没有 <title> / <h1>，退到第一个 h2
  const h2 = h1Text ? null : /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(src);
  const h2Text = h2 ? cleanText(h2[1]) : "";

  const title = clip(titleText || h1Text || h2Text || "未命名文档", 120);

  const description = extractMeta(src, "description") || extractMeta(src, "og:description");
  const keywords = extractMeta(src, "keywords");

  let excerpt = description;
  if (!excerpt) {
    const bodyHtml = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(src)?.[1] ?? src;
    const paras = Array.from(bodyHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
      .map((m) => cleanText(m[1]))
      .filter((t) => t.length >= 12);
    excerpt = clip(paras[0] || cleanText(bodyHtml));
  }

  const tags = Array.from(
    new Set(
      keywords
        .split(/[,，;；、]/)
        .map((t) => t.trim())
        .filter(Boolean)
    )
  ).slice(0, 6);

  if (/<script\b/i.test(src)) warnings.push("已移除 <script> 脚本（保证前台安全）");
  if (/<link\b[^>]*stylesheet/i.test(src)) warnings.push("已移除外部样式表 <link>，只保留内联 <style>");

  return {
    format: "html",
    title,
    excerpt,
    tags,
    slug: slugify(title),
    readMinutes: estimateReadMinutes(src),
    content: src,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* HTML：渲染前的处理（CSS 作用域化）                                   */
/* ------------------------------------------------------------------ */

const ROOT = ".html-doc";

const NESTED_AT = /^@(media|supports|layer|container|scope|document)\b/i;
const OPAQUE_AT = /^@(-[a-z]+-)?(keyframes|font-face|page|property|counter-style|font-feature-values)\b/i;

function skipString(css: string, i: number): number {
  const quote = css[i];
  let j = i + 1;
  while (j < css.length) {
    if (css[j] === "\\") {
      j += 2;
      continue;
    }
    if (css[j] === quote) return j + 1;
    j++;
  }
  return css.length;
}

function findBlockEnd(css: string, open: number): number {
  let depth = 0;
  let i = open;
  while (i < css.length) {
    const c = css[i];
    if (c === '"' || c === "'") {
      i = skipString(css, i);
      continue;
    }
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function splitSelectors(sel: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '"' || c === "'") {
      const end = skipString(sel, i);
      current += sel.slice(i, end);
      i = end - 1;
      continue;
    }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      out.push(current);
      current = "";
      continue;
    }
    current += c;
  }
  if (current.trim()) out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

function scopeOne(sel: string): string {
  if (!sel) return "";
  if (sel.startsWith("@")) return sel;

  let out = sel;
  let compound = false; // 修饰符是否直接贴在 html/body 后面（如 body.dark）

  for (let guard = 0; guard < 5; guard++) {
    const m = /^(?::root|html|body)(?=[\s>+~.:#[]|$)/i.exec(out);
    if (!m) break;

    const rest = out.slice(m[0].length);
    const next = rest[0] ?? "";

    if (/[.#[:]/.test(next)) {
      // body.dark / html[data-x] / :root:has(...) —— 修饰条件挂到根容器上
      out = rest;
      compound = true;
      break;
    }

    out = rest.trimStart();
    if (/^[>+~]/.test(out)) out = out.slice(1).trimStart();
    compound = false;
  }

  if (!out) return ROOT;
  if (out.startsWith(ROOT)) return out;
  if (compound && /^[.:#[]/.test(out)) return `${ROOT}${out}`;
  return `${ROOT} ${out}`;
}

function scopeSelectors(sel: string): string {
  const mapped = splitSelectors(sel).map(scopeOne).filter(Boolean);
  return Array.from(new Set(mapped)).join(", ");
}

/** 固定定位在后台上会跑到视口上，统一改成绝对定位，由 .html-doc 作为定位上下文 */
function neutralizeFixed(block: string): string {
  return block.replace(/position\s*:\s*fixed\b/gi, "position: absolute");
}

function scopeRules(css: string): string {
  let out = "";
  let i = 0;
  const n = css.length;

  while (i < n) {
    let j = i;
    let brace = -1;
    let semi = -1;
    while (j < n) {
      const c = css[j];
      if (c === '"' || c === "'") {
        j = skipString(css, j);
        continue;
      }
      if (c === "/" && css[j + 1] === "*") {
        const end = css.indexOf("*/", j + 2);
        j = end < 0 ? n : end + 2;
        continue;
      }
      if (c === "{") {
        brace = j;
        break;
      }
      if (c === ";") {
        semi = j;
        break;
      }
      j++;
    }

    if (semi >= 0 && (brace < 0 || semi < brace)) {
      const prelude = css.slice(i, semi).trim();
      // @import / @charset 这类顶层声明直接丢弃（避免外部请求）
      if (prelude && !prelude.startsWith("@import") && !prelude.startsWith("@charset") && !prelude.startsWith("@namespace")) {
        out += `${prelude};\n`;
      }
      i = semi + 1;
      continue;
    }

    if (brace < 0) break;

    const prelude = css.slice(i, brace).trim();
    const close = findBlockEnd(css, brace);
    const body = css.slice(brace + 1, close < 0 ? n : close);

    if (prelude.startsWith("@")) {
      if (NESTED_AT.test(prelude)) out += `${prelude}{${scopeRules(body)}}\n`;
      else if (OPAQUE_AT.test(prelude)) out += `${prelude}{${body}}\n`;
      // 其余 @ 规则（@page / @import 之类）忽略
    } else if (prelude) {
      const sel = scopeSelectors(prelude);
      if (sel) out += `${sel}{${neutralizeFixed(body)}}\n`;
    }

    i = close < 0 ? n : close + 1;
  }

  return out;
}

export function scopeCss(rawCss: string): string {
  const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");
  try {
    return scopeRules(css).trim();
  } catch {
    return "";
  }
}

export type RenderableHtml = { html: string; css: string };

/** 把整篇 HTML 文档变成可以嵌进站内的片段 + 作用域化样式 */
export function prepareHtmlDoc(raw: string, opts: { dropTitle?: string } = {}): RenderableHtml {
  let doc = raw.replace(/^\uFEFF/, "");
  const styles: string[] = [];

  // 抽出所有 <style>（只跳过 print 媒体查询）
  doc = doc.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_m, attrs: string, css: string) => {
    if (!/media\s*=\s*["']?print/i.test(attrs)) styles.push(css);
    return "";
  });

  // 只取 body 内容，丢掉 head
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(doc);
  doc = bodyMatch ? bodyMatch[1] : doc.replace(/<head\b[\s\S]*?<\/head>/gi, "");

  // 文档自带的一级标题和文章标题重复时去掉，避免页面上出现两遍
  if (opts.dropTitle) {
    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(doc);
    if (h1 && cleanText(h1[1]).replace(/\s/g, "") === opts.dropTitle.replace(/\s/g, "")) {
      doc = doc.slice(0, h1.index) + doc.slice(h1.index + h1[0].length);
    }
  }

  doc = doc.replace(/<!doctype[^>]*>/gi, "");
  doc = doc.replace(/<\/?(html|body|head)\b[^>]*>/gi, "");
  doc = stripDangerous(doc);

  // 宽表格在窄屏里横向滚动，不把整个正文撑出横向滚动条
  doc = doc.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="html-doc-table">${table}</div>`);

  return { html: doc.trim(), css: styleSheet(styles) };
}

/** 合并多段 <style> 后统一作用域化 */
function styleSheet(list: string[]): string {
  const merged = list.join("\n").trim();
  if (!merged) return "";
  return scopeCss(merged);
}

/* ------------------------------------------------------------------ */
/* 统一入口                                                            */
/* ------------------------------------------------------------------ */

export function parseDocument(fileName: string, raw: string): ParsedDoc {
  const format = detectFormat(fileName, raw);
  return format === "html" ? parseHtmlDoc(raw) : parseMarkdownDoc(raw);
}
