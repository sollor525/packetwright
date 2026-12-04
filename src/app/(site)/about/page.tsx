import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "关于本站",
    description: "了解 Packetwright 产品介绍和手册的阅读方式。",
};

/** 引导初次接触网络安全的访客按问题选产品，再从相应产品页进入手册。 */
export default function AboutPage() {
    return (
        <div className="shell py-16">
            <article className="max-w-2xl space-y-8">
                <header>
                    <h1 className="text-4xl font-semibold">关于 Packetwright</h1>
                    <p className="mt-5 text-lg leading-8 text-dim">
                        这里介绍一组网络安全产品。你可以从工作中遇到的问题出发，了解每款工具能看见什么、可以采取哪些行动。
                    </p>
                </header>
                <section>
                    <h2 className="text-2xl font-medium">怎样找到合适的产品？</h2>
                    <p className="mt-3 leading-8 text-dim">
                        想核对业务系统在交换哪些数据，可以看接口相关产品。要调查网络里的异常连接，可以看入侵检测类产品。要控制哪些连接可以通过，则可以看网关的介绍。
                    </p>
                    <Link href="/products" className="btn btn-primary mt-5">
                        浏览产品介绍
                    </Link>
                </section>
                <section>
                    <h2 className="text-2xl font-medium">在哪里看具体用法？</h2>
                    <p className="mt-3 leading-8 text-dim">
                        进入产品介绍后，可以查看作者发布的手册和配图。博客另行收录关于产品及其使用场景的文章。
                    </p>
                    <Link href="/blog" className="mt-4 inline-block text-brand">
                        阅读博客 →
                    </Link>
                </section>
                <section id="contact" className="border-t border-line pt-6">
                    <h2 className="text-2xl font-medium">联系作者</h2>
                    <p className="mt-3 leading-8 text-dim">
                        对产品或手册有疑问，可以写信到{" "}
                        <a className="text-brand" href="mailto:hi@0xlab.dev">
                            hi@0xlab.dev
                        </a>
                        。
                    </p>
                </section>
            </article>
        </div>
    );
}
