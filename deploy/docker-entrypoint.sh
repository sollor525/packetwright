#!/bin/sh
set -e

DB_PATH="${DATABASE_URL#file:}"
case "$DB_PATH" in
  /*) ;;
  *) DB_PATH="prisma/${DB_PATH#./}" ;;
esac

mkdir -p "$(dirname "$DB_PATH")"

# 更新已有库时保留内容，空库才会生成待发布的示例内容。
# 结构变更需要删表（例如本次去掉产品手册）时 prisma 会拒绝执行，这里给出明确指引而不是静默丢数据。
if ! npx prisma db push --skip-generate; then
  echo "数据库结构与当前代码不一致，通常是要删除旧表。" >&2
  echo "请先备份 data/site.db，再执行：" >&2
  echo '  docker compose run --rm --entrypoint sh site -c "npx prisma db push --skip-generate --accept-data-loss"' >&2
  exit 1
fi
npx tsx prisma/seed.ts

exec npx next start -p "${PORT:-3000}" -H 0.0.0.0
