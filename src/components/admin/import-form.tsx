"use client";

import { useMemo, useRef, useState } from "react";
import { importDocs } from "@/app/admin/actions";
import Markdown from "@/components/markdown";
import { Field, Input, Select, Textarea } from "@/components/admin/ui";
import {
  type DocFormat,
  detectFormat,
  fileSlug,
  parseHtmlDoc,
  parseMarkdownDoc,
  prepareHtmlDoc,
  slugify,
} from "@/lib/doc-import";

type Item = {
  key: string;
  name: string;
  format: DocFormat;
  title: string;
  slug: string;
  tags: string;
  content: string;
  excerpt: string;
  readMinutes: number;
  warnings: string[];
  size: number;
};

type Source = { name: string; text: string; title?: string; format?: DocFormat };

const MAX_FILE = 3.5 * 1024 * 1024;
const MAX_ITEMS = 12;

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 本地 iframe 预览：脚本被 sandbox 关掉，样式不会污染后台 */
function HTMLPreview({ content }: { content: string }) {
  const srcDoc = useMemo(() => {
    const { html, css } = prepareHtmlDoc(content);
    return `<!doctype html><html><head><meta charset="utf-8" />
<style>
  html,body{margin:0;padding:0;background:#05070e;}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;font-size:15px;line-height:1.8;color:#e9eefb;}
  .html-doc{padding:22px 24px;position:relative;word-break:break-word;}
  img,svg,video{max-width:100%;height:auto}
  table{width:100%;border-collapse:collapse}
  th,td{padding:8px 10px;border-bottom:1px solid #1b2537;text-align:left}
  pre{overflow:auto;background:#060a13;border:1px solid #1b2537;border-radius:10px;padding:12px}
  code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
  ${css}
</style></head><body><div class="html-doc">${html}</div></body></html>`;
  }, [content]);

  return (
    <iframe
      title="HTML 预览"
      sandbox=""
      srcDoc={srcDoc}
      className="h-[520px] w-full rounded-lg border border-line bg-[#05070e]"
    />
  );
}

export default function ImportForm({ saved }: { saved?: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<Record<string, boolean>>({});
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteFormat, setPasteFormat] = useState<DocFormat>("markdown");
  const fileInput = useRef<HTMLInputElement>(null);

  const payload = useMemo(
    () =>
      JSON.stringify(
        items.map(({ name, format, title, slug, tags, content, excerpt }) => ({
          name,
          format,
          title,
          slug,
          tags,
          excerpt,
          content,
        }))
      ),
    [items]
  );

  const totalSize = items.reduce((s, i) => s + i.size, 0);

  function addDocs(sources: Source[]) {
    setError("");
    const next: Item[] = [];
    for (const src of sources) {
      const text = src.text;
      if (!text.trim()) continue;
      const format = src.format ?? detectFormat(src.name, text);
      const meta = format === "html" ? parseHtmlDoc(text) : parseMarkdownDoc(text);
      const title = src.title?.trim() || meta.title;
      next.push({
        key: `${src.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: src.name,
        format,
        title,
        slug: fileSlug(src.name) || meta.slug || slugify(title) || `post-${Date.now().toString(36)}`,
        tags: meta.tags.join(", "),
        // Markdown 存解析后的正文（frontmatter、重复标题会被去掉）
        content: format === "markdown" ? meta.content : text,
        excerpt: meta.excerpt,
        readMinutes: meta.readMinutes,
        warnings: meta.warnings,
        size: new Blob([text]).size,
      });
    }
    if (!next.length) return;

    setItems((prev) => {
      const slugs = new Set(prev.map((i) => i.slug));
      const merged = [...prev];
      for (const item of next) {
        if (merged.length >= MAX_ITEMS) break;
        let slug = item.slug;
        let n = 2;
        while (slugs.has(slug)) slug = `${item.slug}-${n++}`;
        slugs.add(slug);
        merged.push({ ...item, slug });
      }
      return merged;
    });
  }

  async function readFiles(list: FileList | File[]) {
    const files = Array.from(list).slice(0, MAX_ITEMS);
    const tooBig: string[] = [];
    const sources: Source[] = [];

    for (const file of files) {
      if (file.size > MAX_FILE) {
        tooBig.push(`${file.name}（${fmtSize(file.size)}）`);
        continue;
      }
      sources.push({ name: file.name, text: await file.text() });
    }

    if (tooBig.length) setError(`单篇超过 3.5MB，已跳过：${tooBig.join("、")}`);
    if (sources.length) addDocs(sources);
  }

  function update(key: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function remove(key: string) {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }

  return (
    <div className="space-y-5">
      {saved !== undefined && saved > 0 && (
        <div className="rounded-lg border border-[#1e5148] bg-[#0d2b28] px-4 py-2.5 text-[12px] text-brand">
          已导入 {saved} 篇文档，可在{" "}
          <a href="/admin" className="underline underline-offset-2">
            概览
          </a>{" "}
          里打开继续调整。
        </div>
      )}

      {/* 上传区 */}
      <section className="rounded-xl border border-line bg-[#0b1220]">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[14px] font-semibold text-fg">选择文件</h2>
          <p className="mt-0.5 text-[11.5px] text-[#64748b]">
            支持 WorkBuddy 导出的 Markdown（.md）与 HTML（.html）文档，可一次拖入多篇；标题、摘要、标签会自动解析。
          </p>
        </div>
        <div className="p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) void readFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInput.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? "border-brand/70 bg-brand/[0.06]" : "border-line-2 hover:border-brand/40"
            }`}
          >
            <span className="mono text-[11px] tracking-[0.16em] text-brand">DROP FILES</span>
            <span className="text-[13px] text-dim">把 .md / .html 文件拖到这里，或点击选择</span>
            <span className="text-[11px] text-[#4d5d75]">
              单篇 ≤ 3.5MB · 单次 ≤ {MAX_ITEMS} 篇 · HTML 文档里的图片建议内嵌为 base64
            </span>
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".md,.markdown,.mdx,.html,.htm,.xhtml,.txt"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void readFiles(e.target.files);
              e.target.value = "";
            }}
          />

          {error && (
            <p className="mt-3 rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-3 py-2 text-[11.5px] text-[#ff8a9b]">
              {error}
            </p>
          )}

          <div className="mt-4">
            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="text-[11.5px] text-[#64748b] hover:text-brand"
            >
              {pasteOpen ? "收起" : "或者直接粘贴 Markdown / HTML 内容 →"}
            </button>

            {pasteOpen && (
              <div className="mt-3 space-y-3 rounded-lg border border-line bg-[#080e19] p-4">
                <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                  <Field label="格式">
                    <Select
                      value={pasteFormat}
                      onChange={(e) => setPasteFormat(e.target.value as DocFormat)}
                    >
                      <option value="markdown">Markdown</option>
                      <option value="html">HTML</option>
                    </Select>
                  </Field>
                  <Field label="标题" hint="留空则从一级标题 / <title> 自动识别">
                    <Input
                      value={pasteTitle}
                      onChange={(e) => setPasteTitle(e.target.value)}
                      placeholder="例如：AF_XDP 收包路径拆解"
                    />
                  </Field>
                </div>
                <Textarea
                  rows={8}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  className="mono !text-[12px]"
                  placeholder={pasteFormat === "html" ? "<article>…</article>" : "## 小标题\n\n正文…"}
                />
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => {
                    addDocs([
                      {
                        name: `pasted-${today()}.${pasteFormat === "html" ? "html" : "md"}`,
                        text: pasteText,
                        title: pasteTitle,
                        format: pasteFormat,
                      },
                    ]);
                    setPasteText("");
                    setPasteTitle("");
                  }}
                  className="btn !h-9 !px-4 !text-[12.5px] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  加入列表
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 待导入列表 + 提交 */}
      <form action={importDocs} className="space-y-5">
        <input type="hidden" name="payload" value={payload} />

        <section className="rounded-xl border border-line bg-[#0b1220]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[14px] font-semibold text-fg">
                待导入 <span className="mono text-brand">{items.length}</span> 篇
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[#64748b]">
                标题与 slug 可在这里改，正文原样保存；导入后仍可在编辑器里继续修改。
              </p>
            </div>
            {items.length > 0 && (
              <span className="mono text-[10.5px] text-[#5f728c]">合计 {fmtSize(totalSize)}</span>
            )}
          </div>

          <div className="divide-y divide-line">
            {items.map((item, idx) => (
              <div key={item.key} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mono grid h-6 w-6 place-items-center rounded-md border border-line-2 text-[10.5px] text-dim">
                    {idx + 1}
                  </span>
                  <span
                    className={`tag ${
                      item.format === "html"
                        ? "!border-[#3b3f7a] !text-[#9aa6ff]"
                        : "!border-brand/30 !text-brand"
                    }`}
                  >
                    {item.format === "html" ? "HTML" : "MD"}
                  </span>
                  <span className="mono min-w-0 flex-1 truncate text-[11.5px] text-[#5f728c]">
                    {item.name} · {fmtSize(item.size)} · {item.readMinutes} min
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreview((p) => ({ ...p, [item.key]: !p[item.key] }))}
                    className="rounded-lg border border-line-2 px-3 py-1 text-[11px] text-dim hover:text-fg"
                  >
                    {preview[item.key] ? "收起预览" : "预览"}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(item.key)}
                    className="rounded-lg border border-[#5c2a33]/60 px-3 py-1 text-[11px] text-[#ff8a9b] hover:bg-[#3a1d24]/50"
                  >
                    移除
                  </button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="标题" className="sm:col-span-2">
                    <Input
                      value={item.title}
                      onChange={(e) => update(item.key, { title: e.target.value })}
                    />
                  </Field>
                  <Field label="URL slug" hint={`/blog/${item.slug}`}>
                    <Input
                      value={item.slug}
                      onChange={(e) => update(item.key, { slug: e.target.value })}
                      className="mono !text-[12px]"
                    />
                  </Field>
                  <Field label="标签" hint="逗号分隔">
                    <Input
                      value={item.tags}
                      onChange={(e) => update(item.key, { tags: e.target.value })}
                    />
                  </Field>
                </div>

                {item.warnings.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {item.warnings.map((w) => (
                      <li key={w} className="text-[11px] text-[#ffb84d]">
                        · {w}
                      </li>
                    ))}
                  </ul>
                )}

                {preview[item.key] && (
                  <div className="mt-3">
                    {item.format === "html" ? (
                      <HTMLPreview content={item.content} />
                    ) : (
                      <div className="max-h-[520px] overflow-auto rounded-lg border border-line bg-[#080e19] p-6">
                        <Markdown content={item.content} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {items.length === 0 && (
              <p className="px-5 py-12 text-center text-[12.5px] text-[#64748b]">
                还没有加入任何文档。先拖一个 .md 或 .html 文件进来。
              </p>
            )}
          </div>
        </section>

        {items.length > 0 && (
          <section className="rounded-xl border border-line bg-[#0b1220] p-5">
            <div className="grid gap-4 sm:grid-cols-[180px_1fr] sm:items-center">
              <Field label="发布日期">
                <Input type="date" name="publishedAt" defaultValue={today()} />
              </Field>
              <label className="flex items-center gap-2.5 text-[12.5px] text-dim">
                <input type="checkbox" name="publish" className="h-4 w-4 accent-[#2ee6c8]" />
                导入后立即发布（不勾选则存为草稿，确认排版后再发）
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-primary">
                导入 {items.length} 篇
              </button>
              <span className="text-[11.5px] text-[#64748b]">
                只新建文章，不覆盖已有文章；slug 重名会自动加序号。
              </span>
            </div>
          </section>
        )}
      </form>
    </div>
  );
}
