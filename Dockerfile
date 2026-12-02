FROM node:20-bookworm-slim

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
# prisma 在 Debian 上需要 openssl；generate 阶段只需要能解析 schema，不连库
ENV DATABASE_URL="file:/app/data/site.db"

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
# 清缓存必须和安装放同一层，否则只是新增一层删除记录，镜像不会变小
RUN npm ci && npm cache clean --force

COPY . .
RUN npm run build && rm -rf .next/cache

ENV NODE_ENV=production
EXPOSE 3000

RUN chmod +x deploy/docker-entrypoint.sh
CMD ["deploy/docker-entrypoint.sh"]
