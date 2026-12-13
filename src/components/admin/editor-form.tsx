"use client";

import { useState, type FormEvent, type ReactNode } from "react";

/** 编辑表单持有打开时的版本。服务器拒绝过期或无效的输入时，保留控件中的文本供核对。 */
export default function EditorForm({
    save,
    version,
    label,
    className,
    children,
    confirmation,
}: {
    /** 受会话保护的操作，返回目标页、刷新当前页的指示或可修正的错误。 */
    save: (
        publish: boolean,
        fields: FormData,
    ) => Promise<{ error?: string; destination?: string; reload?: boolean }>;
    /** 打开页面时的版本，新建时为空。 */ version?: string;
    /** 表单在辅助阅读器中显示的名称。 */ label: string;
    /** 保留编辑器原有布局。 */ className: string;
    /** 各类页面自己的编辑字段和提交按钮。 */ children: ReactNode;
    /** 撤回等操作提交前显示的确认文字。 */ confirmation?: string;
}) {
    const [opened] = useState(version);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    /** 从被点击的按钮确定是否发布，只在保存成功后重新载入数据库里的新版本。 */
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || (confirmation && !window.confirm(confirmation))) return;
        const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const fields = new FormData(event.currentTarget);
        if (opened !== undefined) fields.set("editVersion", opened);
        setBusy(true);
        setError("");
        try {
            const result = await save(button?.value === "publish", fields);
            if (result.error) setError(result.error);
            else if (result.destination) window.location.assign(result.destination);
            else if (result.reload) window.location.reload();
        } catch {
            setError("保存未完成，当前输入已保留。请核对登录状态和最新版本后重试。");
        } finally {
            setBusy(false);
        }
    }
    return (
        <form method="post" aria-label={label} className={className} onSubmit={submit}>
            <fieldset className="contents" disabled={busy}>
                {children}
            </fieldset>
            {busy && <p role="status">正在保存…</p>}
            {error && (
                <div role="alert">
                    <p>{error}</p>
                    <a
                        href={typeof window === "undefined" ? "" : window.location.href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand"
                    >
                        在新窗口核对最新版本
                    </a>
                </div>
            )}
        </form>
    );
}
