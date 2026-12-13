import { prisma } from "@/lib/db";
import type { ListParams } from "@/lib/listing";
import { browseNotes } from "@/lib/library/discovery";
import { Facets, ListPager, ListSearch } from "@/components/list-controls";
import NoteList from "@/components/note-list";

export const dynamic = "force-dynamic";
export const metadata = {
    title: "技术笔记",
    description: "按关键词和主题查找网络与安全项目中的实测记录和排查过程。",
};

/** 保留原有标签链接，服务器仅返回当前页公开笔记的标题和摘要。 */
export default async function BlogPage({ searchParams }: { searchParams: Promise<ListParams> }) {
    const params = await searchParams;
    const data = await prisma.$transaction((tx) => browseNotes(tx, params));
    const filters = { q: data.q, tag: data.tag };
    const active = !!(data.q || data.tag);
    return (
        <div className="reading-shell directory-page">
            <header className="directory-intro">
                <h1>技术笔记</h1>
                <p>网络与安全项目中的实测记录、遇到的问题，以及排查过程。</p>
            </header>
            <ListSearch path="/blog" filters={filters} label="搜索笔记" hint="输入标题、摘要关键词或标签" />
            <Facets path="/blog" filters={filters} field="tag" label="标签" options={data.tags} />
            <section aria-labelledby="result-heading" className="directory-results">
                <div className="reading-heading">
                    <h2 id="result-heading">{active ? "筛选结果" : "按日期浏览"}</h2>
                    <span>共 {data.total} 篇笔记</span>
                </div>
                {data.rows.length ? (
                    <NoteList notes={data.rows} />
                ) : (
                    <p className="reading-empty">
                        {active
                            ? "没有找到匹配的笔记。可以换个关键词，或清除筛选。"
                            : "目前还没有已发布的笔记。"}
                    </p>
                )}
            </section>
            <ListPager path="/blog" filters={filters} page={data.page} pages={data.pages} />
        </div>
    );
}
