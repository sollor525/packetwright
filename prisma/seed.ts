import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** 空库时写入一份示例项目和一篇示例文章，仅用于说明各字段怎么写，默认是草稿。 */
async function main() {
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Product" SET "sort" = "sort" WHERE 0`;
        if ((await tx.product.count()) || (await tx.post.count())) {
            console.log("已有站点内容，跳过初始化。");
            return;
        }
        await tx.product.create({
            data: {
                slug: "example-project",
                name: "示例项目",
                tagline: "一句话说明这个项目解决了谁的什么问题。",
                category: "网络安全",
                status: "开发中",
                version: "v0.1.0",
                stack: "VPP、AF_XDP、ClickHouse",
                summary:
                    "这里写两到三句摘要，会出现在项目列表的卡片上。说清适用场景和现在到什么程度，不用写得像宣传稿。",
                description: [
                    "## 它要解决什么问题",
                    "",
                    "从具体场景写起：谁在什么情况下遇到了什么麻烦，现在的做法为什么不够用。",
                    "",
                    "## 怎么做的",
                    "",
                    "写清关键取舍，比如为什么选这条数据面路径、为什么用这个存储。",
                    "",
                    "### 数据面",
                    "",
                    "这一段是三级标题，详情页右侧的目录会把它列在二级标题下面。",
                    "",
                    "## 现在是什么状态",
                    "",
                    "已经能用的部分、还没做的部分，以及已知的限制。",
                ].join("\n"),
                features: JSON.stringify([
                    { title: "关键能力一", desc: "一句话说明它能做什么，以及做到什么程度。" },
                    { title: "关键能力二", desc: "同上，避免堆形容词，尽量给出可核对的数字。" },
                ]),
                featured: true,
                sort: 0,
                published: false,
            },
        });
        await tx.post.create({
            data: {
                slug: "example-post",
                title: "示例文章：一次排查的完整记录",
                excerpt: "摘要会显示在文章列表和分享卡片上，一到两句话即可。",
                tags: "排查, 数据面",
                readMinutes: 6,
                content: [
                    "## 现象",
                    "",
                    "先写观察到的现象，带上能复现的条件。",
                    "",
                    "## 定位过程",
                    "",
                    "按时间顺序写试过什么、排除了什么，包括走错的路。",
                    "",
                    "## 结论",
                    "",
                    "最后给出结论和仍然没弄清的部分。",
                ].join("\n"),
                published: false,
            },
        });
        console.log("已写入示例项目与示例文章，均为草稿，可在后台修改后发布。");
    });
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
