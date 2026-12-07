import { trashAction } from "@/app/admin/actions";
import type { PageKind } from "@/lib/library/pages";

/** 回收操作带原记录版本；永久删除另外列出受影响手册数并要求确认。 */
export default function TrashButton({
    kind,
    id,
    version,
    operation = "remove",
    title = "",
    docs = 0,
    compact = false,
}: {
    /** 页面用途。 */ kind: PageKind;
    /** 页面编号。 */ id: string;
    /** 列表所见版本。 */ version: string;
    /** 回收、恢复或最终清除。 */ operation?: "remove" | "restore" | "purge";
    /** 确认用名称。 */ title?: string;
    /** 子手册数量。 */ docs?: number;
    /** 列表中用与其他小按钮一致的高度。 */ compact?: boolean;
}) {
    const target = compact
        ? "shrink-0 whitespace-nowrap rounded-lg border border-line-2 px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-line-3 hover:text-fg"
        : "btn";
    return (
        <form action={trashAction} className="inline-block shrink-0">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="editVersion" value={version} />
            <input type="hidden" name="operation" value={operation} />
            {operation === "purge" ? (
                <details>
                    <summary>永久删除</summary>
                    <label className="block">
                        <input type="checkbox" name="confirmed" required /> 确认永久删除《{title}》
                        {kind === "product" ? "及其 " + docs + " 篇手册" : ""}和修订历史
                    </label>
                    <button className="btn">确认永久删除</button>
                </details>
            ) : (
                <button className={target} type="submit">
                    {operation === "restore" ? "恢复为草稿" : "移入回收站"}
                </button>
            )}
        </form>
    );
}
