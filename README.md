# Packetwright · 个人主站

个人开发者主站：发布自研安全产品（NDR / API 安全监测 / IPS）、产品手册、界面截图、demo 链接，以及技术博客（支持导入 WorkBuddy 导出的 Markdown / HTML 文档）。

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript
- **样式**：Tailwind CSS v4（设计变量集中在 `src/app/globals.css`）
- **数据**：Prisma 6 + SQLite（本地单文件，零运维）
- **写操作**：Server Actions，无独立后端服务
- **鉴权**：HMAC 签名 cookie，后台单口令登录

---

## 一、代码在哪

```
C:\Users\alan\WorkBuddy\spaces\2026_11_22_00-11-14
```

关键目录：

```
├─ src/app/(site)/              前台：首页 / 产品 / 博客 / 关于
│   ├─ page.tsx                 首页
│   ├─ products/[slug]/         产品详情（概述、功能、手册、截图、demo）
│   ├─ products/[slug]/docs/    手册正文
│   ├─ blog/                    博客列表、文章页
│   └─ about/                   关于
├─ src/app/admin/               后台：登录 + 概览 + 产品/文章 CRUD + 文档导入
│   └─ actions.ts               所有写操作（Server Actions）
├─ src/components/              站点组件、Markdown 渲染、导入的 HTML 渲染
├─ src/lib/                     数据库、鉴权、工具函数、文档解析（doc-import.ts）
├─ prisma/schema.prisma         数据模型：Product / Doc / Screenshot / Post
├─ prisma/seed.ts               初始内容（3 个产品 + 5 篇博客）
├─ content/*.md                 长文正文源文件（种子数据引用）
├─ public/shots/*.svg           产品界面示意图
├─ deploy/                      Nginx 配置样例、容器入口脚本
├─ Dockerfile / docker-compose.yml
└─ .env.example                 环境变量模板
```

---

## 二、本地跑起来

环境要求：Node.js ≥ 20，npm ≥ 10。

```bash
cd C:/Users/alan/WorkBuddy/spaces/2026_11_22_00-11-14

npm install                # 首次
cp .env.example .env       # Windows 用 copy .env.example .env
npm run db:push            # 建表（生成 prisma/dev.db）
npm run db:seed            # 灌初始内容，只需一次
npm run dev                # http://localhost:3000
```

- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin （开发环境口令 `admin123`）
- 改数据结构后：`npm run db:push` 再 `npm run db:seed`（种子脚本会清空同名 slug 后重建，博客若含你手动导入的文章请注意）
- 看数据：`npm run db:studio`

生产模式自测：

```bash
npm run build && npm start   # 同样 3000 端口
```

### 本机部署（Windows，双击即用）

不想记命令就用根目录的两个脚本：

| 操作 | 做法 |
| --- | --- |
| 启动 | 双击 `start-site.bat` |
| 改完代码重新构建 | 先双击 `deploy/local/stop.bat`，再执行 `start-site.bat --rebuild` |
| 停止 | 双击 `deploy/local/stop.bat`，或直接关掉窗口 |
| 用 Docker 跑 | 双击 `deploy/local/docker-up.bat`（见方案 B） |

Node 版和容器版都占 3000 端口，二选一：切 Docker 前先 `stop.bat`，切回来先 `docker compose down`。

`start-site.bat` 会自动判断：依赖没装就 `npm ci`，没有 `.env` 就从模板复制，没有数据库就建表+灌种子，没有构建产物就 `npm run build`，然后以生产模式监听 3000 端口。

访问地址：

- 本机：http://localhost:3000
- 局域网：`http://<你的内网IP>:3000`，手机连同一 Wi-Fi 可直接打开（`ipconfig` 查 IPv4；本机当前为 `10.108.19.50`）
- 后台：`/admin`，口令取自 `.env` 的 `ADMIN_PASSWORD`

开机自启（可选）：任务计划程序 → 创建任务 → 触发器选「登录时」→ 操作「启动程序」指向 `start-site.bat`，起始目录填项目根目录。

> 局域网访问需要防火墙放行 node.exe 的入站连接；首次启动时若弹出 Windows 防火墙提示，勾选「专用网络」允许即可。

---

## 三、部署

### 方案 A：云服务器 + Node + pm2 + Nginx（推荐，最省事）

适合 1 核 2G 的轻量服务器（阿里云 / 腾讯云 / 搬瓦工都行），SQLite 落在本机磁盘，无需额外数据库。

**1. 装环境（Ubuntu 22.04 为例）**

```bash
# Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx

# pm2
sudo npm i -g pm2
```

**2. 传代码 + 装依赖**

```bash
sudo mkdir -p /opt/packetwright && sudo chown $USER:$USER /opt/packetwright
# 在本地项目目录执行（Windows 可用 Git Bash / scp / WinSCP）：
rsync -av --exclude node_modules --exclude .next --exclude .tmp \
      --exclude prisma/dev.db ./ user@your-server:/opt/packetwright/

cd /opt/packetwright
npm ci --omit=dev=false     # 构建需要 devDependencies
```

**3. 配置环境变量（务必改掉默认口令）**

```bash
cp .env.example .env
nano .env
```

```ini
DATABASE_URL="file:/opt/packetwright/prisma/prod.db"
ADMIN_PASSWORD="你的强口令"
SESSION_SECRET="openssl rand -hex 32 的输出"
```

**4. 建库 + 首次灌数据 + 构建**

```bash
npm run db:push
npm run db:seed           # 只想空白站就从零在后台加内容，可跳过
npm run build
```

**5. 用 pm2 托管**

```bash
pm2 start npm --name packetwright -- start
pm2 save
pm2 startup            # 按提示复制执行它输出的那行命令，实现开机自启
pm2 logs packetwright  # 看日志
```

**6. Nginx 反代 + HTTPS**

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/conf.d/packetwright.conf
sudo nano /etc/nginx/conf.d/packetwright.conf   # 改 server_name 为你的域名
sudo nginx -t && sudo systemctl reload nginx

# 免费证书（需要域名已解析到这台机器）
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
```

`X-Forwarded-Proto` 那一行别删：后台登录 cookie 的 secure 标记靠它判断，删了走 HTTPS 也能登录，但会退化成非 secure cookie。

### 方案 B：Docker Compose（本机或服务器通用）

```bash
cp .env.example .env && nano .env       # 改 ADMIN_PASSWORD、SESSION_SECRET
docker compose up -d --build
docker compose logs -f                  # 首次会建表并灌种子数据
```

Windows 下不想敲命令：双击 `deploy/local/docker-up.bat`，它先检查引擎、端口、`.env`，再构建并启动。

实测数据（本机 Docker Desktop 29.1，linux/amd64）：

| 项目 | 结果 |
| --- | --- |
| 镜像体积 | 1.5 GB（全量 node_modules，已清 npm/构建缓存） |
| 首次构建 | 2–3 分钟 |
| 容器内存 | 约 160 MB 空载 |
| 启动 | 首次自动建表 + 灌种子，之后复用数据卷 |

要点：

- 数据落在宿主机 `./data/site.db`。`docker compose up --build` 重建容器不会丢，`docker compose down` 也不会，只有 `docker compose down -v` 才删。
- 首次启动日志出现 `[boot] 初始化数据库`，之后是 `[boot] 复用已有数据库`。
- 端口默认只绑 `127.0.0.1:3000`（前面挂 Nginx）；要让手机/同事直连，把 `docker-compose.yml` 里改成 `"3000:3000"`。
- 常用命令：

```bash
docker compose ps                      # 状态
docker compose logs -f --tail 50       # 日志
docker compose restart                 # 重启
docker compose exec site npx tsx prisma/seed.ts   # 重新灌种子
docker compose down                    # 停止（保留数据）
```

- **拉不到基础镜像怎么办**：`auth.docker.io` 在国内经常超时（报 `Bad Gateway`）。先从镜像源拉取再打标签，Dockerfile 不用改：

```bash
docker pull docker.m.daocloud.io/library/node:20-bookworm-slim
docker tag  docker.m.daocloud.io/library/node:20-bookworm-slim node:20-bookworm-slim
docker compose up -d --build
```

### 方案 D：Oracle Cloud ARM 实例（Ampere A1，2 核 12G）

思路同方案 B（Docker Compose + 宿主机 Nginx），差别在于 Oracle 是 ARM 架构、且有两层防火墙。完整步骤见 **[deploy/oracle-arm/README.md](deploy/oracle-arm/README.md)**，要点三条：

1. **必须在实例上原生构建**，不要用 x86 机器构建好再搬过去（Prisma 引擎与 Node 原生模块架构不匹配）。
2. **两层防火墙都要开**：VCN 安全列表放行 TCP 80/443；机器内 Ubuntu 用 `iptables -I INPUT 1 ...`，Oracle Linux 用 `firewalld`。
3. 宿主机准备交给 `deploy/oracle-arm/setup.sh`：装 Docker/Nginx、放行端口、生成随机 `.env`。

```bash
sudo git clone https://github.com/sollor525/packetwright.git /opt/packetwright
cd /opt/packetwright && sudo bash deploy/oracle-arm/setup.sh
sudo docker compose up -d --build && sudo docker compose logs -f
```

### 方案 C：Vercel / Serverless

Next.js 本身可以直接部署，但**当前用的是 SQLite 文件库，Vercel 的文件系统是只读+临时的，必须换库**：

1. `prisma/schema.prisma` 里 `provider = "sqlite"` 改成 `"postgresql"`（Vercel Postgres / Neon / Supabase 均可），`DATABASE_URL` 换成连接串（建议带 `?sslmode=require&pgbouncer=true`）。
2. `npm run db:push` 换成在 CI 或本地对远程库执行一次；后续建议改用 `prisma migrate deploy`。
3. 后台导入的图片若用相对路径会失效——目前只支持 base64 内嵌或外链图片。
4. 环境变量在 Vercel 控制台配置，别提交 `.env`。

代码本身无需改动即可在 Vercel 运行（所有页面都是 `force-dynamic`，不会在构建期访问数据库）。

---

## 四、后台怎么发内容

入口 `http://localhost:3000/admin`，口令取 `.env` 里的 `ADMIN_PASSWORD`（初始值 `admin123`）。登录有效期 12 小时，过期会自动回登录页并提示。

**发产品**：侧栏「新建产品」→ 填名称与 slug（slug 就是 URL，如 `xflow-ndr`）→ 保存。保存后同一页往下依次是「手册」和「界面截图」两个区块，都在这个页面里加。

**发文章（手写）**：侧栏「新建文章」→ 标题、slug、标签、摘要、正文。正文格式可选 Markdown 或 HTML，Markdown 支持表格、代码块、引用。

**发文章（直接上传文档）**：侧栏「导入文档」，也就是 `/admin/posts/import`。

- 拖入 `.md` / `.markdown` / `.mdx` / `.html` / `.htm` / `.txt`，一次最多 12 篇，单篇 ≤ 3.5 MB
- 也可以点「或者直接粘贴」，把内容贴进去再选格式
- 每个文件自动解析标题、标签、摘要、阅读时长，slug 默认取文件名（如 `afxdp-retro.html` → `/blog/afxdp-retro`）
- 解析结果可以逐项改，点「预览」能在原地看渲染效果
- 不勾「导入后立即发布」就存草稿；导入后仍可在编辑器里继续改
- HTML 文档会抽出正文与内联样式，样式被限制在正文容器内；`<script>`、`<iframe>`、`on*` 事件、外链样式都会被清掉
- 遇到同名 slug 会自动加 `-2`、`-3` 后缀，不会覆盖已有文章

**发产品手册**：产品编辑页 → 手册区块 → 标题、slug、正文（Markdown）→ 添加。同一产品下手册 slug 不能重复。

两个常见卡点：slug 重复会提示「这个 slug 已经被占用了」；文档里的图片若是相对路径会 404，因为 WorkBuddy 导出的 HTML 通常已把图片转成 base64 内嵌，没转的话请把图片放进 `public/` 并把 `src` 改成 `/文件名.png`。

## 五、环境变量

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `DATABASE_URL` | Prisma 连接串。相对路径以 `prisma/` 为基准 | `file:./dev.db` / `file:/app/data/site.db` |
| `ADMIN_PASSWORD` | 后台登录口令，生产必改 | `S0me-L0ng-Passw0rd` |
| `SESSION_SECRET` | 会话 cookie 签名密钥，≥32 字节 | `openssl rand -hex 32` |
| `PORT` | 仅容器内使用，默认 3000 | `3000` |

---

## 六、数据备份与迁移

```bash
# 备份（Node 方案，DB 路径看你 .env）
cp prisma/prod.db backups/prod-$(date +%F).db

# 恢复
cp backups/prod-2026-11-22.db prisma/prod.db && pm2 restart packetwright
```

SQLite 备份就是复制文件；建议加一条 cron：`0 3 * * * cp /opt/packetwright/prisma/prod.db /opt/packetwright/backups/prod-$(date +\%F).db`。

---

## 七、常见问题

**登录成功却跳回登录页**
生产模式只在 HTTPS 下加 secure cookie。用 `http://IP:3000` 直接访问时，先确认 Nginx 带了 `X-Forwarded-Proto $scheme`；没配域名证书就先走 `http://IP`（此时代码不会加 secure，可以登录）。

**导入的 HTML 报告图片裂了**
文档里 `<img src="xxx.png">` 是相对路径时会 404。WorkBuddy 导出的 HTML 通常已把图片转 base64，若没有，请把图片放进 `public/` 并把 `src` 改成 `/文件名.png`。

**导入的 HTML 顶栏不吸顶**
为避免遮住整站导航，文档内的 `position: fixed` 被改成了 `absolute`，会随正文滚动。

**端口被占用**
`npm run dev` 固定 3000。改端口：`npx next dev -p 3001`（生产对应 `next start -p`，容器改 `PORT`）。

**改了 schema 之后线上报字段不存在**
在服务器上执行 `npx prisma db push`，然后 `pm2 restart packetwright`。
