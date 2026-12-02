import { prepareHtmlDoc } from "@/lib/doc-import";

/**
 * 渲染导入的 HTML 文档：
 * - 抽出 body 内容，样式做 .html-doc 作用域隔离
 * - 用容器卡片兜住排版，避免整篇文档的 body 背景把站点撑坏
 */
export default function HtmlDoc({ content, title }: { content: string; title?: string }) {
  const { html, css } = prepareHtmlDoc(content, { dropTitle: title });

  return (
    <div className="html-doc-wrap">
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <div className="html-doc" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
