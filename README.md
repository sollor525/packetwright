# Packetwright · 个人主站

Packetwright 面向想了解网络与安全项目的读者。访客可以搜索项目介绍与技术笔记，作者可以在后台导入带图的 Markdown / HTML、维护草稿、发布或回退版本、导出离线资料，并备份和恢复整站。

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript
- **样式**：Tailwind CSS v4（设计变量集中在 `src/app/globals.css`）
- **数据**：Prisma 6 + SQLite（正文、本站图片及版本历史共用一个数据库）
- **写操作**：Server Actions 和 Next.js Route Handlers，共用后台登录会话
- **鉴权**：HMAC 签名 cookie，后台单口令登录

---

## 一、项目目录

关键目录：

```
├─ src/app/(site)/              前台首页、项目、技术笔记和关于页
│   ├─ page.tsx                 首页
│   ├─ projects/                项目目录和详情（介绍、功能、截图与演示入口）
│   ├─ blog/                    博客列表、文章页
│   └─ about/                   关于
├─ src/app/admin/               后台：登录 + 概览 + 产品/文章 CRUD + 文档导入
│   └─ actions.ts               编辑、发布和回退（Server Actions）
├─ src/components/              站点组件、Markdown 渲染、导入的 HTML 渲染
├─ src/lib/                     数据库、鉴权、工具函数、文档解析（doc-import.ts）
├─ prisma/schema.prisma         项目、文章、图片、修订与备份设置
├─ prisma/seed.ts               空库建立六份项目参考稿和一篇示例文章，均为草稿
├─ content/project-shots/      项目参考稿的原始配图，补入草稿时作为私有图片保存
├─ content/*.md                 早期版本的示例稿源
├─ public/shots/*.svg           产品界面示意图
├─ deploy/                      Nginx 配置样例、容器入口脚本
├─ Dockerfile / docker-compose.yml
└─ .env.example                 环境变量模板
```

---

## 二、本地跑起来

环境要求：Node.js ≥ 20，npm ≥ 10。

```bash
npm ci                     # 安装锁定版本的依赖
cp .env.example .env       # Windows 用 copy .env.example .env，再设置后台口令和签名密钥
npm run db:push            # 建表（生成 prisma/dev.db）
npm run db:seed            # 空库写入示例项目和文章草稿，已有内容则跳过
npm run dev                # http://localhost:3000
```

- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin （使用 .env 中设置的 ADMIN_PASSWORD）
- 生产模式（含 Windows 双击启动）需要替换模板中的 `ADMIN_PASSWORD` 和 `SESSION_SECRET`。签名密钥至少 32 字节，可用 `openssl rand -hex 32` 生成。保存后重启服务即可登录。
- 升级已有站点前先备份，再运行 `npm run db:push` 同步结构并重新构建。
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

`start-site.bat` 会自动判断：依赖没装就 `npm ci`，没有 `.env` 就从模板复制，同步数据库结构并仅向空库写草稿，没有构建产物就 `npm run build`，然后以生产模式监听 3000 端口。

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

- 数据落在宿主机 `./data/site.db`。`docker compose up --build` 重建容器不会丢，`docker compose down` 也不会，宿主机目录也保存定时备份。
- 启动时会报告已建立六份草稿，或报告已有内容并跳过初始化。
- 端口默认只绑 `127.0.0.1:3000`（前面挂 Nginx）；要让手机/同事直连，把 `docker-compose.yml` 里改成 `"3000:3000"`。
- 常用命令：

```bash
docker compose ps                      # 状态
docker compose logs -f --tail 50       # 日志
docker compose restart                 # 重启
docker compose exec site npx tsx prisma/seed.ts   # 检查空库初始草稿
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

### 运行环境

整站快照使用 SQLite，定时备份由常驻的 Node 进程每分钟检查一次。部署时需要可持久写入的数据库及备份目录，容器配置已将两者放入同一个挂载目录。

---

## 四、后台怎么发内容

打开后台 `/admin`，从「新建项目」或「新建文章」开始。已有站点可以在「备份与导出 → 项目参考稿」点「补入缺少的项目草稿」。六个项目各带一个使用场景、一张实图和读图说明。已有相同网址的内容（含回收站）会跳过。VPP-IPS 使用项目的告警证据截图，NTA Probe 使用真实控制台展示的示例接口，NSM 展示命令行核验工具处理示例数据的输出。其余三份参考稿使用各项目的发布或验收界面。所有稿件均需作者确认发布。

在编辑页可以预览草稿。点「核对并发布项目」或「核对并发布文章」先保存输入，再显示本次增删的段落、图注、图册顺序及链接。确认后才切换公开版。编辑页的「历史版本 → 对照此版」可查看所选旧版与当前工作稿的差别，点「恢复此版为草稿」后仍可继续编辑。

需要临时撤下已发布的项目或文章时，在内容列表的「更多操作」或编辑页点「撤回到草稿」，确认后访客立即看不到。内容、固定网址和配图都保留为草稿，公开版另存进「历史版本」，随时可以核对后重新发布。

本站托管图片只在有已发布正文或图册使用时对访客开放。共用图片在最后一处公开引用撤下后，访客再次请求会收到 404，恢复发布后同一地址重新可读。升级前已下发的旧缓存要等原缓存有效期结束，有 CDN 的站点可主动清理 `/media/*`。

在后台「链接检查」点「检查公开资料」，可列出失效的站内页面、章节、图片和对应的「编辑来源页」。发布、改名或撤回后可重新运行；外部网站不会被访问。

### 查找项目与笔记

首页优先展示作者推荐的项目。如果还没有设置推荐，首页按目录顺序展示最多三个公开项目。访客可以在「项目」按名称、用途或分类查找，在「技术笔记」按标题、摘要关键词搜索，或选择完整标签筛选。两类公开目录每页显示 12 项。复制当前网址即可分享已选的关键词、分类、标签和页码。

管理员在「内容概览」可按内容类型和发布状态筛选，每页显示 20 项。选择「有未发布修改」可以找出需要审核的修订。改过标题后，输入工作稿标题或原公开标题都能找到同一份资料。从结果行可以编辑、预览，或在「更多操作」中撤回及移入回收站。

### 导入图文

1. 从项目编辑页进入「导入介绍」，或从后台的「导入文档」导入文章。
2. 选择 Markdown、HTML、粘贴正文，或选择包含原始目录结构的文件夹。也可以上传 ZIP、TAR、TAR.GZ 或 TGZ。每包最多 1500 个文件，单文件最多 16 MiB，展开的文件合计最多 64 MiB。资料包中的文件用 UTF-8 编码。
3. 在清单中选出用作项目介绍或文章的文件。每个产品同一批只选一篇作介绍，可勾选「跳过」。普通文件和粘贴正文默认新建，重名时会另取网址。文件夹保留所选根目录以内的路径。要修订原稿，在「保存目标」里选出要更新的页面。带有本站清单的资料包会显示其原有目标。
4. 随包或内嵌的 PNG、JPEG、GIF、WebP、AVIF、SVG 图片由本站保存。外链图片可以保留原网址，也可逐张勾选保存公网 HTTP(S) 副本。保留外链的图片仍依赖原站。SVG 导入保留静态绘图。HTML 会收录同包直接引用的 CSS 样式表及其配图，外部样式表会在预览中提示。
5. 修改用途后「重新核对清单」，确认目标后「保存所选草稿」。预览会逐篇列出缺少的图片、页面、章节及同名来源。作者可以先保存草稿再补齐。核对后如果目标页面已更新或引用的章节消失，系统会要求重新核对。发布时保留固定网址，并把原公开内容收进「历史版本」。

导入页面的私有临时文件供两小时内核对。重新上传时会回收过期资料。编辑项目、文章或图册时，如果另一窗口或导入操作已经保存了更新，当前输入会留在原表单。可选择「在新窗口核对最新版本」，将需要的修改合入最新稿后保存。历史版本也可以先恢复为草稿，再由作者发布。

## 五、环境变量

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `DATABASE_URL` | Prisma 连接串。相对路径以 `prisma/` 为基准 | `file:./dev.db` / `file:/app/data/site.db` |
| `ADMIN_PASSWORD` | 后台登录口令，生产必改 | `S0me-L0ng-Passw0rd` |
| `SESSION_SECRET` | 会话 cookie 签名密钥，≥32 字节 | `openssl rand -hex 32` |
| `BACKUP_DIR` | 可选，整站备份目录，默认在数据库旁的 backups 子目录 | /app/data/backups |
| `BACKUP_MIRROR_DIR` | 可选，Node 服务可写的已挂载备份子目录，供手动和定时备份复制 | `/mnt/backup-server/packetwright` |
| `PACKETWRIGHT_MIRROR_HOST_DIR` | 使用 Docker 异机备份补充配置时指定宿主机的已挂载子目录 | `/mnt/backup-server/packetwright` |
| `BACKUP_DRILL_HOURS` | 可选，正整数。在启用定时备份的前提下，到期后用本次副本演练 | `168` |
| `SITE_ORIGIN` | 可选，检查和恢复时识别同站完整地址所用的公开站点地址 | `https://projects.example.org` |
| `PORT` | 仅容器内使用，默认 3000 | `3000` |

---

## 六、备份、恢复与资料导出

在后台打开「备份与导出」（/admin/maintenance）。

- **发送给读者。** 保持默认的「已发布版（对外阅读）」，勾选需要交付的项目或文章。项目的标题、用途、功能、正文、截图和可编辑原稿都取自公开版。另存的待审稿仅供后台核对。
- **交接编辑稿。** 切换到「含草稿（编辑交接）」，按清单查看每篇实际导出的版本。接收方解压 ZIP 后打开 `index.html` 即可阅读。包中所选页面之间的链接支持中文网址、相对路径和章节，已收录的配图可以断网查看。外部链接和保留在外站的图片仍需联网。在另一站导入 ZIP 时，可按 `packetwright.json` 中的目标核对并保存草稿。缺少本站配图时，导出会列出页面和图片位置，补齐后可重试。
- **找回误删资料。** 在「回收站」选择「恢复为草稿」，核对后再发布。回收项目会一并保留截图、修订和未发布的修改。永久删除需要勾选确认。
- **备份整站。** 「立即备份」生成一致的 SQLite 快照，包含已发布页面、草稿、回收站、版本历史、配图和定时设置，也会收录旧版页面引用且仍存在于 public 目录中的图片。服务器上的登录口令和签名密钥来自环境变量，迁移时在目标机器单独配置。可下载副本到另一台机器保存。
- **定时备份。** 勾选启用，填写间隔小时和保留份数。后台显示最近一次定时成功时间以及失败原因。服务运行期间到期会生成副本，重启后继续检查。数量限制作用于定时副本；手动备份和恢复前副本保存在同一目录，可由服务器管理员清理。
- **恢复整站。** 上传本站后台生成的 `.db`，核对各类记录的数量和缺图提示，再确认替换。缺图时可继续恢复文字，随后按提示补图。恢复前自动保存当前站点，替换在同一事务中完成。当前版本也能直接恢复上一版尚无回收站和编辑版本号的整站快照。恢复完成后应重新打开编辑页。
- **旧手册。** 上传含旧手册的整站快照后会列出手册和所属项目。「单独下载旧手册原稿」可取回 Markdown / HTML、待审稿、历史版本和快照中的配图，站点内容保持原样。要随整站恢复，在清单下勾选「恢复时将旧手册转为文章草稿」。转换会保留跨篇链接和章节，同名文章会获得新网址，原已回收的手册进入文章回收站。缺图会在确认前提示。
- **恢复演练。** 在「恢复演练」选择本机或异机副本，默认使用该位置最新的一份。系统将副本恢复到独立空库，核实各表记录数及配图引用，再各抽查一个项目、一篇文章和一张图片；某类数据为空时会在结果中注明。全部通过后记录时间、文件及抽查对象。失败原因显示在后台，上次成功记录继续保留。
- **旧版首次升级。** 尚无网页备份入口时，应先停止旧服务，备份现有 SQLite 数据库及其日志文件、手工放入 public 的图片和部署配置，再执行结构同步。

旧站已有网页备份入口且仍保存手册时，先在旧站下载整站备份。使用独立数据目录启动新版，上传这份备份核对手册和图片，完成迁移后再切换。这样也能保留原站供对照。

### 配置异机副本

先把另一台机器提供的存储挂载到本站主机，在挂载点内建立专用子目录并授予站点进程读写权限。把变量填入部署环境后重启服务。

- **Node 部署**使用 `BACKUP_MIRROR_DIR` 指向这个子目录。
- **Docker 部署**在 `.env` 设置 `PACKETWRIGHT_MIRROR_HOST_DIR`，使用以下命令挂载已有目录。宿主机源目录不存在时 Compose 会报错。

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.mirror.yml up -d --build
```

手动或定时创建快照后，先完成本机备份，再把完整文件复制到目标目录。复制失败仍可下载本机文件。两处分别按设置保留定时文件，恢复前的保护副本保存在本机。可在「恢复演练」选择「异机备份」直接验证复制结果。尚未挂载异机存储时，使用「本机备份」即可演练。

本地验证可运行 `npm test` 和 `npm run build`。回归测试在临时目录建立独立数据库。

## 七、常见问题

**登录成功却跳回登录页**
生产模式只在 HTTPS 下加 secure cookie。用 `http://IP:3000` 直接访问时，先确认 Nginx 带了 `X-Forwarded-Proto $scheme`；没配域名证书就先走 `http://IP`（此时代码不会加 secure，可以登录）。

**导入的 HTML 报告图片裂了**
请在「导入文档」选择完整的原始文件夹或压缩包，对照预览中的缺图路径补齐文件。远程站点的图片可在导入时选择保存副本。

**导入的 HTML 顶栏不吸顶**
为避免遮住整站导航，文档内的 `position: fixed` 被改成了 `absolute`，会随正文滚动。

**端口被占用**
`npm run dev` 固定 3000。改端口：`npx next dev -p 3001`（生产对应 `next start -p`，容器改 `PORT`）。

**改了 schema 之后线上报字段不存在**
在服务器上执行 `npx prisma db push`，然后 `pm2 restart packetwright`。
