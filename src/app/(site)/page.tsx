import Link from "next/link";
import ProductCard from "@/components/product-card";
import { ArrowRight, BookIcon, TerminalIcon, UserIcon } from "@/components/icons";
import { prisma } from "@/lib/db";
import { fmtDate, fmtMonth } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** 首次到访时的三条引导：看项目、读笔记、了解作者。 */
const GUIDE = [
    {
        icon: BookIcon,
        title: "看项目",
        desc: "每个项目一页讲清：要解决什么问题、怎么做的、现在是什么状态。",
        href: "/projects",
    },
    {
        icon: TerminalIcon,
        title: "读技术笔记",
        desc: "数据面性能、流量分析、检测规则，都是实测数据和排错记录。",
        href: "/blog",
    },
    {
        icon: UserIcon,
        title: "关于我",
        desc: "在做什么方向，以及怎么联系。",
        href: "/about",
    },
];

/** 首页只展示已经发布的项目和文章；未发布的内容只在后台可见。 */
export default async function HomePage() {
    const [projects, posts, projectCount, postCount] = await Promise.all([
        prisma.product.findMany({
            where: { deletedAt: null, published: true, featured: true },
            select: {
                id: true,
                slug: true,
                name: true,
                category: true,
                accent: true,
                tagline: true,
                summary: true,
                updatedAt: true,
                shots: { select: { imageUrl: true, title: true }, orderBy: { sort: "asc" }, take: 1 },
            },
            orderBy: { sort: "asc" },
        }),
        prisma.post.findMany({
            where: { deletedAt: null, published: true },
            select: {
                id: true,
                slug: true,
                title: true,
                excerpt: true,
                publishedAt: true,
                readMinutes: true,
            },
            orderBy: { publishedAt: "desc" },
            take: 3,
        }),
        prisma.product.count({ where: { deletedAt: null, published: true } }),
        prisma.post.count({ where: { deletedAt: null, published: true } }),
    ]);

    // 最近更新取「最新的文章」与「最近改动的项目」中较晚的一个；都没有时留空。
    const latestAt =
        posts[0]?.publishedAt ??
        projects.reduce<Date | null>(
            (late, p) => (!late || p.updatedAt > late ? p.updatedAt : late),
            null,
        );

    const stats = [
        { label: "项目", value: projectCount ? String(projectCount) : "即将上线" },
        { label: "技术笔记", value: postCount ? String(postCount) : "即将上线" },
        { label: "最近更新", value: latestAt ? fmtMonth(latestAt) : "即将上线" },
    ];

    // 两类内容都还没有时，首页只保留一块说明，避免出现两个几乎一样的空状态。
    const nothingYet = projectCount === 0 && postCount === 0;

    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-lines opacity-60" />

            {/* 首屏：左边说明这是个人站点，右边给出三条入口与内容统计 */}
            <section className="shell relative pt-16 pb-14 sm:pt-20">
                <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-stretch lg:gap-16">
                    <div>
                        <p className="eyebrow">Packetwright · 个人项目与技术笔记</p>
                        <h1 className="display-title mt-5 max-w-[14em]">
                            做数据面与安全的东西，
                            <br className="hidden sm:block" />
                            把过程写下来
                        </h1>
                        <p className="lead mt-6">
                            这里是我自己做的几个项目，以及做这些项目时的技术笔记。项目页写明它解决什么问题、界面长什么样、现在是什么状态；笔记记录实测数据、踩过的坑和排查过程。
                        </p>

                        <div className="mt-9 flex flex-wrap items-center gap-3">
                            <Link className="btn btn-primary btn-lg" href="/projects">
                                浏览项目
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link className="btn btn-lg" href="/blog">
                                读技术笔记
                            </Link>
                        </div>
                    </div>

                    <div className="card flex flex-col overflow-hidden">
                        <div className="px-4 pt-4 pb-3">
                            <span className="mono text-[10.5px] tracking-[0.16em] text-faint">
                                从这里开始
                            </span>
                        </div>
                        <div className="flex-1 divide-y divide-line">
                            {GUIDE.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <Link
                                        key={item.title}
                                        href={item.href}
                                        className="group flex items-start gap-4 px-4 py-4 transition-colors hover:bg-white/[0.025]"
                                    >
                                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-2 bg-white/[0.03] text-brand">
                                            <Icon className="h-4.5 w-4.5" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1.5 text-[14.5px] font-medium text-fg">
                                                {item.title}
                                                <ArrowRight className="h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                                            </span>
                                            <span className="mt-1 block text-[12.5px] leading-6 text-dim">
                                                {item.desc}
                                            </span>
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>

                        {nothingYet ? (
                            <p className="border-t border-line px-4 py-4 text-[12px] leading-6 text-faint">
                                第一批项目和笔记发布后，会显示在这里。
                            </p>
                        ) : (
                            <dl className="grid grid-cols-3 gap-2 border-t border-line px-4 py-3.5">
                                {stats.map((item) => (
                                    <div key={item.label}>
                                        <dd className="text-[18px] font-semibold leading-none text-fg">
                                            {item.value}
                                        </dd>
                                        <dt className="mt-1.5 text-[10.5px] text-faint">{item.label}</dt>
                                    </div>
                                ))}
                            </dl>
                        )}
                    </div>
                </div>
            </section>

            <div className="shell space-y-20 pb-20">
                <section aria-labelledby="projects">
                    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h2 id="projects" className="section-title">
                                项目
                            </h2>
                            <p className="mt-2.5 text-[13.5px] text-dim">
                                自己做的项目，每个都写明动机、做法和当前状态。
                            </p>
                        </div>
                        <Link
                            className="inline-flex items-center gap-1.5 text-[13px] text-brand transition-opacity hover:opacity-80"
                            href="/projects"
                        >
                            查看全部项目
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    {projects.length ? (
                        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                            {projects.map((p) => (
                                <ProductCard key={p.id} product={p} />
                            ))}
                        </div>
                    ) : (
                        <div className="card px-6 py-14 text-center">
                            <p className="text-[15px] font-medium text-fg">
                                {nothingYet ? "第一批内容正在整理" : "第一批项目正在整理"}
                            </p>
                            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                                {nothingYet
                                    ? "项目和笔记都还没发布。想先知道这个站在做什么，可以看关于页。"
                                    : "项目还没发布出来。在等它的这段时间，可以先看技术笔记。"}
                            </p>
                            <Link className="btn mt-6" href={nothingYet ? "/about" : "/blog"}>
                                {nothingYet ? "了解这个站" : "读技术笔记"}
                            </Link>
                        </div>
                    )}
                </section>

                {!nothingYet && (
                    <section aria-labelledby="posts">
                    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h2 id="posts" className="section-title">
                                技术笔记
                            </h2>
                            <p className="mt-2.5 text-[13.5px] text-dim">
                                实测数据、踩坑记录与线上排查过程。
                            </p>
                        </div>
                        <Link
                            className="inline-flex items-center gap-1.5 text-[13px] text-brand transition-opacity hover:opacity-80"
                            href="/blog"
                        >
                            全部笔记
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    {posts.length ? (
                        <div className="grid gap-4 md:grid-cols-3">
                            {posts.map((p) => (
                                <Link
                                    className="card card-hover group flex flex-col p-6"
                                    key={p.id}
                                    href={"/blog/" + p.slug}
                                >
                                    <div className="mono flex items-center gap-2 text-[11px] text-faint">
                                        <span>{fmtDate(p.publishedAt)}</span>
                                        <span className="h-1 w-1 flex-none rounded-full bg-line-2" />
                                        <span>{p.readMinutes} 分钟读完</span>
                                    </div>
                                    <h3 className="mt-3 text-[16.5px] font-medium leading-snug text-fg transition-colors group-hover:text-brand">
                                        {p.title}
                                    </h3>
                                    <p className="mt-2.5 line-clamp-3 flex-1 text-[13px] leading-7 text-dim">
                                        {p.excerpt}
                                    </p>
                                    <span className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] text-brand">
                                        阅读全文
                                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <div className="card px-6 py-14 text-center">
                            <p className="text-[15px] font-medium text-fg">技术笔记正在整理</p>
                            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                                第一篇文章还没发布。等不及的话，可以先看项目。
                            </p>
                            <Link className="btn mt-6" href="/projects">
                                浏览项目
                            </Link>
                        </div>
                    )}
                    </section>
                )}
            </div>
        </div>
    );
}
