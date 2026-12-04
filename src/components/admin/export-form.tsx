"use client";

import { useState, type FormEvent } from "react";
import { Card } from "./ui";

/** 供下载清单使用的最小数据，标题和状态对应作者实际选择的版本。 */
export type ExportChoice = {
    /** 页面编号、类型和所属产品。 */ id: string;
    /** 页面类型。 */ kind: string;
    /** 产品路径段。 */ group: string;
    /** 当前编辑标题。 */ title: string;
    /** 公开主记录标题。 */ liveTitle: string;
    /** 访客能否看到，包括所属产品的公开状态。 */ visible: boolean;
    /** 当前编辑版本是否为草稿，包括从未发布的独立稿。 */ hasDraft: boolean;
};

/** 默认打包对外版本。作者主动切换交接包后可带走草稿；缺图时原地显示服务器检查结果。 */
export default function ExportForm({ items }: { items: ExportChoice[] }) {
    const [edition, setEdition] = useState("published");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    /** 使用当前选择生成 ZIP；仅收到成功响应后才开始浏览器下载。 */
    async function download(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setBusy(true);
        try {
            const form = new FormData(event.currentTarget);
            if (!form.has("page")) throw new Error("请勾选需要导出的资料。");
            const res = await fetch("/admin/api/export", { method: "POST", body: form });
            if (!res.ok) throw new Error((await res.json()).error || "导出失败。");
            const href = URL.createObjectURL(await res.blob());
            const a = document.createElement("a");
            a.href = href;
            a.download = "packetwright-content.zip";
            a.click();
            setTimeout(() => URL.revokeObjectURL(href), 60000);
        } catch (e) {
            setError(e instanceof Error ? e.message : "导出失败。");
        } finally {
            setBusy(false);
        }
    }
    /** 切换版本后重建选择，避免把交接包中的非公开页面带入对外导出。 */
    function option(p: ExportChoice) {
        const working = edition === "working";
        const title = working ? p.title : p.liveTitle;
        const status =
            working && p.hasDraft
                ? "草稿"
                : p.visible
                  ? "已发布版"
                  : working
                    ? "已发布版（所属产品尚未公开）"
                    : "尚未公开";
        return (
            <label className="ml-3 block" key={p.id}>
                <input
                    type="checkbox"
                    name="page"
                    disabled={!working && !p.visible}
                    value={p.kind + ":" + p.id}
                />{" "}
                {p.kind === "product" ? "产品介绍与截图" : title} · {status}
            </label>
        );
    }
    return (
        <Card title="导出图文资料" desc="解压 ZIP 后打开 index.html 阅读，或在另一站导入。">
            <form onSubmit={download} aria-label="导出所选资料" className="space-y-3">
                <label>
                    导出版本{" "}
                    <select
                        name="edition"
                        value={edition}
                        onChange={(e) => {
                            setEdition(e.target.value);
                            setError("");
                        }}
                    >
                        <option value="published">已发布版（对外阅读）</option>
                        <option value="working">含草稿（编辑交接）</option>
                    </select>
                </label>
                <div key={edition}>
                    {items
                        .filter((p) => p.kind === "product")
                        .map((p) => (
                            <fieldset key={p.id} className="my-3">
                                <legend>{edition === "working" ? p.title : p.liveTitle}</legend>
                                {option(p)}
                                {items.filter((d) => d.kind === "doc" && d.group === p.group).map(option)}
                            </fieldset>
                        ))}
                    {items.some((p) => p.kind === "post") && (
                        <fieldset>
                            <legend>博客文章</legend>
                            {items.filter((p) => p.kind === "post").map(option)}
                        </fieldset>
                    )}
                </div>
                <button className="btn" disabled={busy}>
                    导出所选资料
                </button>
                <p role="status">{busy ? "正在检查配图并生成资料包…" : ""}</p>
                {error && (
                    <p role="alert" className="whitespace-pre-wrap break-all">
                        {error}
                    </p>
                )}
            </form>
        </Card>
    );
}
