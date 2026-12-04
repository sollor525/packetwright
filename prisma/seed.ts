import { PrismaClient } from "@prisma/client";
import { addIntroductions } from "../src/lib/library/templates";

const prisma = new PrismaClient();

/** 仅为空内容库建立六份草稿；先获得 SQLite 写锁，重复启动或并发执行均保留已有内容。 */
async function main() {
    await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Product" SET "sort" = "sort" WHERE 0`;
        if (
            (await tx.product.count()) ||
            (await tx.post.count()) ||
            (await tx.media.count()) ||
            (await tx.revision.count())
        ) {
            console.log("已有站点内容，跳过初始化。");
            return;
        }
        await addIntroductions(tx);
        console.log("已建立六份产品草稿，可在后台预览和发布。");
    });
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
