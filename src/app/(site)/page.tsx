import Link from "next/link";
import ProductCard from "@/components/product-card";
import { ArrowRight, BookIcon, PlayIcon, TerminalIcon } from "@/components/icons";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** 首次到访时的三条引导，分别对应选产品、查手册、读文章。 */
const GUIDE = [
    {
        icon: PlayIcon,
        title: "按问题选产品",
        desc: "从工作中遇到的具体问题出发，看哪款产品能发现它、能做什么处置。",
        href: "/products",
        action: "查看产品介绍",
    },
    {
        icon: BookIcon,
        title: "查使用手册",
        desc: "每款产品附带安装、配置与排错手册，配图对应界面上的每个区域。",
        href: "/products",
        action: "进入产品手册",
    },
    {
        icon: TerminalIcon,
        title: "读工程笔记",
        desc: "记录检测思路、数据面性能与实战排查过程，可以按主题浏览。",
        href: "/blog",
        action: "浏览技术博客",
    },
];

/** 首页只展示作者已经发布的产品和文章，首批草稿通过后台单独预览。 */
export default async function HomePage() {
    const [products, posts, productCount, docCount, postCount] = await Promise.all([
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
                shots: { select: { imageUrl: true, title: true }, orderBy: { sort: "asc" }, take: 1 },
            },
            orderBy: { sort: "asc" },
        }),
        prisma.post.findMany({
            where: { deletedAt: null, published: true },
            select: { id: true, slug: true, title: true, excerpt: true, publishedAt: true, readMinutes: true },
            orderBy: { publishedAt: "desc" },
            take: 3,
        }),
        prisma.product.count({ where: { deletedAt: null, published: true } }),
        prisma.doc.count({
            where: { deletedAt: null, published: true, product: { deletedAt: null, published: true } },
        }),
        prisma.post.count({ where: { deletedAt: null, published: true } }),
    ]);

    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-lines opacity-60" />

            {/* 首屏：左边说明站点用途，右边给出三条明确入口 */}
            <section className="shell relative pt-16 pb-14 sm:pt-20">
                <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-stretch lg:gap-16">
                    <div>
                        <p className="eyebrow">Packetwright · 网络安全产品与工程笔记</p>
                        <h1 className="display-title mt-5 max-w-[16em]">
                            看清网络里的异常，
                            <br className="hidden sm:block" />
                            守住接口与边界
                        </h1>
                        <p className="lead mt-6">
                            这里介绍一组网络安全产品：每款产品适合什么场景、能帮你发现什么问题、看到结果后可以做什么。配套手册和博客记录了具体用法与排查过程。
                        </p>

                        <div className="mt-9 flex flex-wrap items-center gap-3">
                            <Link className="btn btn-primary btn-lg" href="/products">
                                浏览产品介绍
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link className="btn btn-lg" href="/blog">
                                阅读技术博客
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

                        <dl className="grid grid-cols-3 gap-2 border-t border-line px-4 py-3.5">
                            {[
                                { label: "公开产品", value: productCount },
                                { label: "手册章节", value: docCount },
                                { label: "工程笔记", value: postCount },
                            ].map((item) => (
                                <div key={item.label}>
                                    <dd className="text-[18px] font-semibold leading-none text-fg">
                                        {item.value}
                                    </dd>
                                    <dt className="mt-1.5 text-[10.5px] text-faint">{item.label}</dt>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>
            </section>

            <div className="shell space-y-20 pb-20">
                <section aria-labelledby="products">
                    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h2 id="products" className="section-title">
                                产品
                            </h2>
                            <p className="mt-2.5 text-[13.5px] text-dim">
                                按使用场景整理，先看它解决什么问题，再看怎么用。
                            </p>
                        </div>
                        <Link
                            className="inline-flex items-center gap-1.5 text-[13px] text-brand transition-opacity hover:opacity-80"
                            href="/products"
                        >
                            查看全部产品
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    {products.length ? (
                        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                            {products.map((p) => (
                                <ProductCard key={p.id} product={p} />
                            ))}
                        </div>
                    ) : (
                        <div className="card px-6 py-14 text-center">
                            <p className="text-[15px] font-medium text-fg">产品介绍正在整理中</p>
                            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-7 text-dim">
                                作者还没有把产品设为首页展示。可以先到产品页查看全部已发布内容，或在后台发布后刷新本页。
                            </p>
                            <Link className="btn mt-6" href="/products">
                                查看全部产品
                            </Link>
                        </div>
                    )}
                </section>

                {posts.length > 0 && (
                    <section aria-labelledby="posts">
                        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <h2 id="posts" className="section-title">
                                    近期文章
                                </h2>
                                <p className="mt-2.5 text-[13.5px] text-dim">
                                    检测思路、性能测试与线上排查的实际记录。
                                </p>
                            </div>
                            <Link
                                className="inline-flex items-center gap-1.5 text-[13px] text-brand transition-opacity hover:opacity-80"
                                href="/blog"
                            >
                                全部文章
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            {posts.map((p) => (
                                <Link
                                    className="card card-hover group flex flex-col p-6"
                                    key={p.id}
                                    href={"/blog/" + p.slug}
                                >
                                    <div className="mono flex items-center gap-2 text-[11px] text-faint">
                                        <span>{fmtDate(p.publishedAt)}</span>
                                        <span className="h-1 w-1 rounded-full bg-line-2" />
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
                    </section>
                )}
            </div>
        </div>
    );
}
