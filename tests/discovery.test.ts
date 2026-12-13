import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { browseNotes, browseProjects, homeProjects } from "../src/lib/library/discovery";
import { browseEditor } from "../src/lib/library/editor-list";
import { listUrl } from "../src/lib/listing";

let db: PrismaClient;
let root: string;
before(async () => {
    root = await mkdtemp(join(tmpdir(), "packetwright-list-"));
    const datasourceUrl = "file:" + join(root, "lists.db");
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
        env: { ...process.env, DATABASE_URL: datasourceUrl },
        stdio: "pipe",
    });
    db = new PrismaClient({ datasourceUrl });
    const day = new Date("2025-06-01T00:00:00Z");
    await db.post.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
            slug: "note-" + String(i).padStart(2, "0"),
            title: "旧笔记 " + i,
            publishedAt: day,
            published: true,
            views: 2,
            tags: i === 0 ? "API， 流量,API" : i === 1 ? "GraphAPI,流量" : "归档",
            excerpt: i === 0 ? "速率提升 50%_A" : "",
            draft:
                i === 0
                    ? JSON.stringify({ title: "待审新标题", tags: "待审标签", excerpt: "编辑备注" })
                    : null,
        })),
    });
    await db.post.createMany({
        data: [
            { slug: "unpublished", title: "私有标题", tags: "私有标签", published: false, views: 3 },
            {
                slug: "recycled",
                title: "已回收",
                tags: "回收标签",
                published: true,
                deletedAt: day,
                views: 600,
            },
        ],
    });
    await db.product.createMany({
        data: Array.from({ length: 13 }, (_, i) => ({
            slug: "project-" + String(i).padStart(2, "0"),
            name: "项目 " + i,
            category: i === 0 ? "监测" : "工具",
            published: true,
            sort: 1,
            tagline: i === 0 ? "如何查询 10%_ 的线路？" : "",
            summary: "查看状态",
            draft: i === 0 ? JSON.stringify({ name: "待审项目名", category: "草稿类别" }) : null,
        })),
    });
    await db.product.createMany({
        data: [
            { slug: "private", name: "私有项目", category: "私有类别", published: false },
            { slug: "gone", name: "回收项目", category: "回收类别", published: true, deletedAt: day },
        ],
    });
});
after(async () => {
    await db?.$disconnect();
    if (root) await rm(root, { recursive: true, force: true });
});

test("首页在没有推荐时仍展示公开项目，作者选定推荐后只展示选中的项目", async () => {
    const initial = await homeProjects(db);
    assert.equal(initial.hasFeatured, false);
    assert.deepEqual(
        initial.rows.map((row) => row.slug),
        ["project-00", "project-01", "project-02"],
    );
    await db.$transaction(async (tx) => {
        await tx.product.updateMany({
            where: { slug: { in: ["project-12", "private", "gone"] } },
            data: { featured: true },
        });
        const selected = await homeProjects(tx);
        assert.equal(selected.hasFeatured, true);
        assert.deepEqual(
            selected.rows.map((row) => row.slug),
            ["project-12"],
        );
    });
});

test("公开项目目录只读公开字段，支持按用途、类别和字面标点定位，页码稳定", async () => {
    const lookup = (params: Record<string, string>) => db.$transaction((tx) => browseProjects(tx, params));
    const first = await lookup({});
    assert.equal(first.total, 13);
    assert.equal(first.rows.length, 12);
    const last = await lookup({ page: "9999999999999999999999" });
    assert.equal(last.page, 2);
    assert.equal(last.rows.length, 1);
    assert(!first.rows.some((row) => row.id === last.rows[0].id));
    assert.deepEqual(first.categories.map((item) => item.category).sort(), ["工具", "监测"]);
    assert.equal((await lookup({ q: "%_", c: "监测" })).rows[0].name, "项目 0");
    assert.equal((await lookup({ q: "如何查询", c: "工具" })).total, 0);
    assert.equal((await lookup({ q: "待审项目名" })).total, 0);
    assert.equal((await lookup({ q: "PROJECT-12" })).total, 1);
});

test("技术笔记保留旧标签网址，整词筛选，搜索与分页都使用公开版", async () => {
    const lookup = (params: Record<string, string>) => db.$transaction((tx) => browseNotes(tx, params));
    const first = await lookup({});
    const second = await lookup({ page: "2" });
    assert.equal(first.total, 25);
    assert.equal(first.rows.length, 12);
    assert.equal(first.rows[0].slug, "note-00");
    assert.equal(second.rows[0].slug, "note-12");
    assert(first.rows[0].publishedAt instanceof Date);
    assert.equal((await lookup({ page: "999" })).page, 3);
    const subset = await lookup({ tag: "API", q: "%_A" });
    assert.equal(subset.total, 1);
    assert.equal(subset.rows[0].title, "旧笔记 0");
    assert.equal(new Map(subset.tags).get("API"), 1);
    assert.equal(new Map(subset.tags).get("流量"), 2);
    assert.equal((await lookup({ q: "待审新标题" })).total, 0);
    assert(!subset.tags.some(([tag]) => /私有|回收|待审/.test(tag)));
    assert.equal(
        new URL(listUrl("/blog", { q: "%_A", tag: "流量" }, 2), "http://local").searchParams.get("q"),
        "%_A",
    );
});

test("后台能按工作稿和原公开标题定位修订，状态统计排除回收内容并与分页一致", async () => {
    const lookup = (params: Record<string, string>) => db.$transaction((tx) => browseEditor(tx, params));
    const all = await lookup({});
    assert.equal(all.total, 40);
    assert.equal(all.rows.length, 20);
    assert.equal(Number(all.stats.changed), 2);
    assert.equal(Number(all.stats.drafts), 2);
    assert.equal(Number(all.stats.views), 53);
    const old = await lookup({ kind: "post", state: "changed", q: "旧笔记" });
    assert.equal(old.total, 1);
    assert.equal(old.rows[0].title, "待审新标题");
    const pending = await lookup({ q: "待审项目名", state: "changed" });
    assert.equal(pending.rows[0].state, "changed");
    assert.equal(pending.rows[0].kind, "product");
    assert.equal((await lookup({ kind: "post", state: "published" })).total, 24);
    assert.equal((await lookup({ kind: "post", state: "draft" })).rows[0].slug, "unpublished");
    assert.equal((await lookup({ q: "已回收" })).total, 0);
    const end = await lookup({ page: "2" });
    assert.equal(new Set([...all.rows, ...end.rows].map((r) => r.kind + r.id)).size, 40);
});
