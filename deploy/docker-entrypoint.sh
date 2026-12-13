#!/bin/sh
set -e

DB_PATH="${DATABASE_URL#file:}"
case "$DB_PATH" in
  /*) ;;
  *) DB_PATH="prisma/${DB_PATH#./}" ;;
esac

mkdir -p "$(dirname "$DB_PATH")"

# 更新已有库时保留内容，空库才会生成待发布的示例内容。
# Prisma 提示结构同步将删除旧表时，保留原库，供管理员导出和核对。
if ! npx prisma db push --skip-generate; then
    echo "数据库结构同步失败，请查看上方 Prisma 提示。" >&2
    echo "若提示将删除旧手册，请先在旧站后台下载整站备份，并保留原数据目录。" >&2
    echo "使用独立数据目录启动新版，在「备份与导出」检查该备份、下载原稿或确认手册转为文章草稿，核对后再切换站点。" >&2
    exit 1
fi
npx tsx prisma/seed.ts

exec npx next start -p "${PORT:-3000}" -H 0.0.0.0
