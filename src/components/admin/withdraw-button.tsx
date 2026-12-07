"use client";

import { useActionState } from "react";
import { withdrawToDraft } from "@/app/admin/actions";
import type { PageKind } from "@/lib/library/pages";

const NOUN: Record<PageKind, string> = { product: "产品", post: "文章", doc: "手册" };

/**
 * 把已发布页面撤回到草稿。撤回后访客立即看不到，内容与网址保留，
 * 随时可以在编辑页重新发布；提交前先说明后果，避免误点。
 */
export default function WithdrawButton({
    kind,
    id,
    version,
    title,
    size = "sm",
}: {
    /** 页面用途。 */ kind: PageKind;
    /** 页面编号。 */ id: string;
    /** 列表或编辑页打开时的版本，用于确认没有别处改过。 */ version: string;
    /** 确认提示中显示的页面名称。 */ title: string;
    /** 列表用紧凑尺寸，编辑页用常规按钮。 */ size?: "sm" | "md";
}) {
    const [state, action, pending] = useActionState(withdrawToDraft, {} as { error?: string; ok?: boolean });
    const compact = size === "sm";
    return (
        <form
            action={action}
            className="inline-flex shrink-0 flex-wrap items-center gap-2"
            onSubmit={(event) => {
                const ok = window.confirm(
                    `撤回这${NOUN[kind]}后，访客将看不到《${title}》。\n` +
                        "内容和网址都会保留为草稿，之后可以重新发布。确定撤回？",
                );
                if (!ok) event.preventDefault();
            }}
        >
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="editVersion" value={version} />
            <button
                type="submit"
                disabled={pending}
                title={`撤回《${title}》为草稿，访客将看不到`}
                className={
                    "shrink-0 whitespace-nowrap rounded-[10px] border border-[#4d3a1c] text-[#ffb84d] transition-colors hover:bg-[#ffb84d]/10 disabled:opacity-60 " +
                    (compact
                        ? "px-3 py-1.5 text-[11.5px]"
                        : "inline-flex h-[42px] items-center px-5 text-[14px]")
                }
            >
                {pending ? "撤回中…" : "撤回到草稿"}
            </button>
            {state.ok && <span className="text-[11px] text-brand">已撤回</span>}
            {state.error && (
                <span role="alert" className="text-[11px] text-danger">
                    {state.error}
                </span>
            )}
        </form>
    );
}
