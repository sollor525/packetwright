import { addProjectExamples } from "../src/lib/library/project-examples";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** 空库写入六份项目参考稿和一篇示例文章，全部交由作者核对后发布。 */
async function main() {
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Product" SET "sort" = "sort" WHERE 0`;
        if ((await tx.product.count()) || (await tx.post.count())) {
            console.log("已有站点内容，跳过初始化。");
            return;
        }
        await addProjectExamples(tx);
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
        console.log("已写入六份项目参考稿与示例文章，均为草稿，可在后台修改后发布。");
    });
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
