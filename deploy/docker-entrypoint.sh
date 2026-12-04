#!/bin/sh
set -e

DB_PATH="${DATABASE_URL#file:}"
case "$DB_PATH" in
  /*) ;;
  *) DB_PATH="prisma/${DB_PATH#./}" ;;
esac

mkdir -p "$(dirname "$DB_PATH")"

# 更新已有库时保留内容，空库才会生成待发布的产品草稿。
npx prisma db push --skip-generate
npx tsx prisma/seed.ts

exec npx next start -p "${PORT:-3000}" -H 0.0.0.0
