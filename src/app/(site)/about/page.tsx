import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, MailIcon } from "@/components/icons";
import { SITE_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
    title: "关于本站",
    description: "Packetwright 是一个个人站点，放作者自己做的网络与安全项目，以及相关的技术笔记。",
};

/** 说明这个站是什么、作者在做什么、站上有什么、怎么联系。 */
export default function AboutPage() {
    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] grid-lines opacity-45" />

            <div className="shell relative pt-14 pb-16">
                <header className="max-w-3xl">
                    <h1 className="display-title">关于 {SITE_NAME}</h1>
                    <p className="lead mt-5">
                        这是一个个人站点。我把自己做过的项目和踩过的坑放在这里，不为卖东西，只为把东西讲清楚。
                    </p>
                </header>

                <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-14">
                    <article className="space-y-10">
                        <section>
                            <h2 className="section-title">这里是什么</h2>
                            <p className="prose-text mt-3">
                                一个自己写、自己维护的站点。没有编辑流程，也没有投稿入口；所有内容都由一个人写，写完就发。因此这里的说法只代表我个人的判断，不是任何厂商的官方口径。
                            </p>
                        </section>

                        <section className="border-t border-line pt-8">
                            <h2 className="section-title">我在做什么</h2>
                            <p className="prose-text mt-3">
                                主要方向是网络数据面与流量安全：数据包怎么被高效转发、流量里能看出什么、发现异常之后能做什么处置。平时打交道最多的是 VPP、AF_XDP、DPDK 这类数据面技术，以及流量分析与检测规则的落地。
                            </p>
                            <p className="prose-text mt-3">
                                站上的项目都是在这个方向上的尝试，规模不大，但都跑起来过，也都留下了实测数据。
                            </p>
                        </section>

                        <section className="border-t border-line pt-8">
                            <h2 className="section-title">站上有什么</h2>
                            <p className="prose-text mt-3">
                                两类内容。一是项目：每个项目一页，讲清它解决什么问题、界面长什么样、现在是什么状态。二是技术笔记：把测试过程、性能数据和排查经历写下来，别人少走一步弯路就算没白写。
                            </p>
                            <div className="mt-5 flex flex-wrap gap-3">
                                <Link className="btn btn-primary" href="/projects">
                                    浏览项目
                                    <ArrowRight className="h-4 w-4" />
                                </Link>
                                <Link className="btn" href="/blog">
                                    读技术笔记
                                </Link>
                            </div>
                        </section>

                        <section id="contact" className="border-t border-line pt-8">
                            <h2 className="section-title">联系</h2>
                            <p className="prose-text mt-3">
                                对某个项目、某篇文章有疑问，或者发现写错了，直接写信给我就行。说清你关心的是哪一篇、哪个环节，回复会更快。
                            </p>
                            <a className="btn mt-5" href={`mailto:${SITE_EMAIL}`}>
                                <MailIcon className="h-4 w-4" />
                                {SITE_EMAIL}
                            </a>
                        </section>
                    </article>

                    <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
                        <div className="card card-top p-6">
                            <div className="mono text-[11px] tracking-[0.18em] text-faint">联系方式</div>
                            <p className="mt-3 text-[13.5px] leading-7 text-dim">
                                邮件是最稳妥的联系方式，地址如下。
                            </p>
                            <a
                                href={`mailto:${SITE_EMAIL}`}
                                className="mt-4 flex items-center gap-2 text-[14px] text-brand transition-opacity hover:opacity-80"
                            >
                                <MailIcon className="h-4 w-4 shrink-0" />
                                <span className="break-all">{SITE_EMAIL}</span>
                            </a>
                        </div>

                        <div className="card p-6">
                            <div className="mono text-[11px] tracking-[0.18em] text-faint">站内入口</div>
                            <ul className="mt-4 space-y-2.5 text-[13.5px] text-dim">
                                <li>
                                    <Link href="/projects" className="transition-colors hover:text-brand">
                                        项目
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/blog" className="transition-colors hover:text-brand">
                                        技术笔记
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/admin" className="transition-colors hover:text-brand">
                                        后台管理
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </aside>
                </div>
            </div>
        </div>
    );
}
