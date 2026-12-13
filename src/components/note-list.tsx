import Link from "next/link";
import type { Post } from "@prisma/client";
import { ArrowRight } from "./icons";
import { fmtDate, parseTags } from "../lib/utils";

/** 笔记按日期排列；在目录中额外给出摘要、标签、阅读时长和阅读量。 */
export default function NoteList({
    notes,
    compact = false,
}: {
    /** 当前页的公开文章，按发布日期和固定网址排序。 */
    notes: Pick<
        Post,
        "id" | "slug" | "title" | "publishedAt" | "excerpt" | "tags" | "readMinutes" | "views"
    >[];
    /** 首页只需要日期、标题和详情入口。 */ compact?: boolean;
}) {
    return (
        <ul className={"entry-list note-list" + (compact ? " compact" : "")}>
            {notes.map((note) => (
                <li key={note.id}>
                    <Link href={"/blog/" + note.slug} className="note-entry">
                        <time dateTime={note.publishedAt.toISOString()}>{fmtDate(note.publishedAt)}</time>
                        <div className="entry-copy">
                            <h3>{note.title}</h3>
                            {!compact && (
                                <>
                                    {note.excerpt && <p>{note.excerpt}</p>}
                                    <p className="note-meta">
                                        {[
                                            ...new Set(parseTags(note.tags)),
                                            note.readMinutes + " 分钟",
                                            note.views.toLocaleString() + " 阅读",
                                        ].join(" · ")}
                                    </p>
                                </>
                            )}
                        </div>
                        <ArrowRight className="entry-arrow" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
