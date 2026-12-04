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
        desc: "从工作中遇到的具体问题出发，看哪款产品能发现它、能采取什么动作。",
        href: "/products",
        action: "查看产品介绍",
    },
    {
        icon: BookIcon,
        title: "查使用手册",
        desc: "每款产品都附带安装、配置与排错手册，配图说明界面上的每个区域。",
        href: "/products",
        action: "进入产品手册",
    },
    {
        icon: TerminalIcon,
        title: "读工程笔记",
        desc: "博客记录检测思路、数据面性能与实战排查过程，可按主题筛选。",
        href: "/blog",
        action: "浏览技术博客",
    },
];

/** 首页只展示作者已经发布的产品和文章，首批草稿通过后台单独预览。 */
export default async function HomePage() {
    const [products, posts] = await Promise.all([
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
    ]);
    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[440px] grid-lines opacity-55" />

            {/* 首屏：说明站点用途，并给出三条明确入口 */}
            <section className="shell relative pt-14 pb-12 sm:pt-20">
                <p className="eyebrow">Packetwright · 网络安全产品与工程笔记</p>
                <h1 className="display-title mt-5 max-w-[18em]">
                    看清网络里的异常，守住接口与边界
                </h1>
                <p className="lead mt-6">
                    这里介绍一组网络安全产品：每款产品适合什么场景、能帮你发现什么问题、看到结果后可以做什么。配套手册和博客记录了具体用法与排查过程。
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link className="btn btn-primary btn-lg" href="/products">
                        浏览产品介绍
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link className="btn btn-lg" href="/blog">
                        阅读技术博客
                    </Link>
                </div>

                <div className="mt-14 grid gap-4 md:grid-cols-3">
                    {GUIDE.map((item) => {
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.title}
                                href={item.href}
                                className="card card-hover card-top group flex flex-col p-6"
                            >
                                <span className="grid h-10 w-10 place-items-center rounded-xl border border-brand/25 bg-brand/10 text-brand">
                                    <Icon className="h-5 w-5" />
                                </span>
                                <h2 className="mt-5 text-[17px] font-semibold text-fg">{item.title}</h2>
                                <p className="mt-2.5 flex-1 text-[13.5px] leading-7 text-dim">{item.desc}</p>
                                <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-brand">
                                    {item.action}
                                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </section>

            <div className="shell space-y-16 py-12">
                <section aria-labelledby="products">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                        <h2 id="products" className="section-title">
                            产品
                        </h2>
                        <Link
                            className="inline-flex items-center gap-1.5 text-[13.5px] text-brand transition-opacity hover:opacity-80"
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
                        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                            <h2 id="posts" className="section-title">
                                近期文章
                            </h2>
                            <Link
                                className="inline-flex items-center gap-1.5 text-[13.5px] text-brand transition-opacity hover:opacity-80"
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
                                    <h3 className="mt-3 text-[17px] font-medium leading-snug text-fg transition-colors group-hover:text-brand">
                                        {p.title}
                                    </h3>
                                    <p className="mt-2.5 line-clamp-3 flex-1 text-[13.5px] leading-7 text-dim">
                                        {p.excerpt}
                                    </p>
                                    <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-brand">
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
