import { prisma } from "@/lib/db";
import type { ListParams } from "@/lib/listing";
import { browseProjects } from "@/lib/library/discovery";
import { Facets, ListPager, ListSearch } from "@/components/list-controls";
import ProductCard from "@/components/product-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "项目", description: "从名称、用途或分类找到感兴趣的网络与安全项目。" };

/** 服务端按网址筛选并分页，初次打开分享链接即可看到所选项目。 */
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<ListParams> }) {
    const params = await searchParams;
    const data = await prisma.$transaction((tx) => browseProjects(tx, params));
    const filters = { q: data.q, c: data.c };
    const active = !!(data.q || data.c);
    return (
        <div className="reading-shell directory-page">
            <header className="directory-intro">
                <h1>项目</h1>
                <p>从实际问题出发，了解每个项目的用途、界面和使用场景。</p>
            </header>
            <ListSearch path="/projects" filters={filters} label="搜索项目" hint="输入项目名、用途或关键词" />
            <Facets
                path="/projects"
                filters={filters}
                field="c"
                label="分类"
                options={data.categories
                    .filter((row) => row.category)
                    .map((row) => [row.category, row._count._all])}
            />
            <section aria-labelledby="result-heading" className="directory-results">
                <div className="reading-heading">
                    <h2 id="result-heading">{active ? "筛选结果" : "项目目录"}</h2>
                    <span>共 {data.total} 个项目</span>
                </div>
                {data.rows.length ? (
                    <ul className="entry-list">
                        {data.rows.map((row) => (
                            <ProductCard key={row.id} product={row} />
                        ))}
                    </ul>
                ) : (
                    <p className="reading-empty">
                        {active
                            ? "没有找到匹配的项目。可以换个关键词，或清除筛选。"
                            : "目前还没有已发布的项目。"}
                    </p>
                )}
            </section>
            <ListPager path="/projects" filters={filters} page={data.page} pages={data.pages} />
        </div>
    );
}
