#!/bin/sh
set -e

DB_PATH="${DATABASE_URL#file:}"
case "$DB_PATH" in
  /*) ;;
  *) DB_PATH="prisma/${DB_PATH#./}" ;;
esac

mkdir -p "$(dirname "$DB_PATH")"

# 首次启动（数据卷是空的）才建表 + 灌初始内容，之后重启不会覆盖你的数据
if [ ! -f "$DB_PATH" ]; then
  echo "[boot] 初始化数据库: $DB_PATH"
  npx prisma db push --skip-generate
  npx tsx prisma/seed.ts || echo "[boot] 种子数据写入失败，可稍后手动执行 npx tsx prisma/seed.ts"
else
  echo "[boot] 复用已有数据库: $DB_PATH"
  npx prisma db push --skip-generate
fi

exec npx next start -p "${PORT:-3000}" -H 0.0.0.0
