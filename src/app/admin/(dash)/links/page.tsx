import Link from "next/link";
import { headers } from "next/headers";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkPublishedLinks } from "@/lib/library/link-check";

export const dynamic = "force-dynamic";

/** 管理员主动运行检查，每次重新读取公开版，结果可直接进入来源页修订。 */
export default async function LinkChecks({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
    await requireAuth();
    const run = (await searchParams).run === "1";
    const request = await headers();
    const host = request.get("host") || "localhost";
    const origin = new URL(
        process.env.SITE_ORIGIN ||
            (request.get("x-forwarded-proto") === "https" ? "https://" : "http://") + host,
    ).origin;
    const data = run
        ? await prisma.$transaction((tx) => checkPublishedLinks(tx, origin), { timeout: 120000 })
        : null;
    return (
        <div className="maintenance-reading space-y-5">
            <header>
                <h1 className="text-2xl">公开资料链接检查</h1>
                <p className="mt-2 text-dim">
                    检查已发布项目和文章中的站内链接、章节及配图。撤回页面或修改章节后可再次检查。
                </p>
            </header>
            <form method="get">
                <input type="hidden" name="run" value="1" />
                <button className="btn btn-primary">{run ? "重新检查" : "检查公开资料"}</button>
            </form>
            {data && (
                <section>
                    <h2 className="section-title">检查结果</h2>
                    <p role="status" className="my-3">
                        共检查 {data.pages} 个公开页面，发现 {data.findings.length} 处问题。
                    </p>
                    <ul className="divide-y divide-line">
                        {data.findings.map((f, i) => (
                            <li key={i} className="space-y-1 py-3">
                                <strong>{f.title}</strong>
                                <p>
                                    {f.reason} · <code>{f.target}</code>
                                </p>
                                <Link className="text-brand" href={f.editor}>
                                    编辑来源页
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
