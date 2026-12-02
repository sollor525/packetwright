/** 后台统一的结果提示条：?saved=1 / ?err=code */
const ERR_TEXT: Record<string, string> = {
  dup: "这个 slug 已经被占用了，换一个再保存（产品和文章各自全局唯一）。",
  docDup: "该产品下已经有一篇同 slug 的手册，换个手册 slug。",
  slug: "产品名称和 slug 不能为空。",
  doc: "手册标题和 slug 不能为空。",
  "1": "标题和 slug 不能为空。",
};

export default function AdminNotice({
  saved,
  err,
  savedText,
}: {
  saved?: string | number | null;
  err?: string | null;
  savedText?: string;
}) {
  if (err) {
    return (
      <div className="rounded-lg border border-[#5c2a33] bg-[#3a1d24] px-4 py-2.5 text-[12px] text-[#ff8a9b]">
        保存失败：{ERR_TEXT[err] ?? "操作未完成，请重试或看服务端日志。"}
      </div>
    );
  }
  if (saved) {
    return (
      <div className="rounded-lg border border-[#1e5148] bg-[#0d2b28] px-4 py-2.5 text-[12px] text-brand">
        {savedText ?? "已保存并刷新前台缓存。"}
      </div>
    );
  }
  return null;
}
