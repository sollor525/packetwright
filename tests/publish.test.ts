import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { draftView, writePage } from "../src/lib/library/pages";
import { withdrawPage } from "../src/lib/library/publish";

test("已发布的产品、手册和文章可撤回到草稿，公开版另存快照", async () => {
    const root = await mkdtemp(join(tmpdir(), "packetwright-publish-"));
    process.env.DATABASE_URL = "file:" + join(root, "site.db");
    const { prisma } = await import("../src/lib/db");
    try {
        execFileSync(
            process.execPath,
            ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"],
            { stdio: "pipe" },
        );

        const product = await prisma.product.create({
            data: { slug: "visible-product", name: "公开产品", summary: "对外介绍", published: true },
        });
        const doc = await prisma.doc.create({
            data: { productId: product.id, slug: "manual", title: "公开手册", published: true },
        });
        const post = await prisma.post.create({
            data: { slug: "visible-post", title: "公开文章", content: "正文", published: true },
        });

        // 手册撤回后返回所属产品编号，供后台定位编辑入口。
        assert.equal(
            await prisma.$transaction((tx) => withdrawPage(tx, "doc", doc.id, doc.editVersion)),
            product.id,
        );
        assert.equal((await prisma.doc.findUniqueOrThrow({ where: { id: doc.id } })).published, false);

        await prisma.$transaction((tx) =>
            withdrawPage(tx, "product", product.id, product.editVersion),
        );
        const withdrawn = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
        assert.equal(withdrawn.published, false);
        assert.equal(withdrawn.name, "公开产品");
        assert.equal(draftView(withdrawn).summary, "对外介绍");
        assert.notEqual(withdrawn.editVersion, product.editVersion);
        // 访客查询按公开状态过滤，撤回后立即查不到。
        assert.equal(
            (await prisma.product.count({ where: { slug: "visible-product", published: true } })),
            0,
        );
        // 公开版另存一份，可在历史版本里恢复。
        const snapshot = JSON.parse(
            (await prisma.revision.findFirstOrThrow({ where: { kind: "product", pageId: product.id } }))
                .snapshot,
        );
        assert.equal(snapshot.summary, "对外介绍");
        assert.equal(snapshot.published, true);

        // 其他窗口用旧版本提交会被拒绝，避免覆盖之后的操作。
        await assert.rejects(
            prisma.$transaction((tx) =>
                withdrawPage(tx, "product", product.id, product.editVersion),
            ),
            /已变化/,
        );
        // 已是草稿时再次撤回不重复留存快照。
        await prisma.$transaction((tx) =>
            withdrawPage(tx, "product", product.id, withdrawn.editVersion),
        );
        assert.equal(
            await prisma.revision.count({ where: { kind: "product", pageId: product.id } }),
            1,
        );

        await prisma.$transaction((tx) => withdrawPage(tx, "post", post.id, post.editVersion));
        assert.equal(await prisma.post.count({ where: { published: true } }), 0);
        assert.equal((await prisma.post.findUniqueOrThrow({ where: { id: post.id } })).content, "正文");

        // 撤回的草稿可以重新发布，访客重新可见。
        await prisma.$transaction((tx) =>
            writePage(tx, "product", product.id, { summary: "重新发布" }, true),
        );
        const republished = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
        assert.equal(republished.published, true);
        assert.equal(republished.summary, "重新发布");
    } finally {
        await prisma.$disconnect();
        await rm(root, { recursive: true, force: true });
    }
});
