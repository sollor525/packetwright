import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, MailIcon } from "@/components/icons";
import { SITE_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
    title: "关于本站",
    description: "了解 Packetwright 产品介绍和手册的阅读方式。",
};

/** 引导初次接触网络安全的访客按问题选产品，再从相应产品页进入手册。 */
export default function AboutPage() {
    return (
        <div className="page-backdrop">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] grid-lines opacity-45" />

            <div className="shell relative pt-14 pb-16">
                <header className="max-w-3xl">
                    <h1 className="display-title">关于 {SITE_NAME}</h1>
                    <p className="lead mt-5">
                        这里介绍一组网络安全产品。你可以从工作中遇到的问题出发，了解每款工具能看见什么、可以采取哪些行动。
                    </p>
                </header>

                <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-14">
                    <article className="space-y-10">
                        <section>
                            <h2 className="section-title">怎样找到合适的产品？</h2>
                            <p className="prose-text mt-3">
                                想核对业务系统在交换哪些数据，可以看接口相关产品。要调查网络里的异常连接，可以看入侵检测类产品。要控制哪些连接可以通过，则可以看网关的介绍。
                            </p>
                            <Link className="btn btn-primary mt-5" href="/products">
                                浏览产品介绍
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </section>

                        <section className="border-t border-line pt-8">
                            <h2 className="section-title">在哪里看具体用法？</h2>
                            <p className="prose-text mt-3">
                                进入产品介绍后，可以查看作者发布的手册和配图。博客另行收录关于产品及其使用场景的文章。
                            </p>
                            <Link
                                href="/blog"
                                className="mt-4 inline-flex items-center gap-1.5 text-[14px] text-brand transition-opacity hover:opacity-80"
                            >
                                阅读博客
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </section>

                        <section id="contact" className="border-t border-line pt-8">
                            <h2 className="section-title">联系作者</h2>
                            <p className="prose-text mt-3">
                                对产品、手册或文章有疑问，可以直接写信。邮件里写清楚你关心的产品和使用场景，回复会更快。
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
                                    <Link href="/products" className="transition-colors hover:text-brand">
                                        产品介绍
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/blog" className="transition-colors hover:text-brand">
                                        技术博客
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
