# 在 Oracle Cloud ARM 实例上部署

面向 Oracle Cloud 免费层 **Ampere A1（2 核 12 GB，aarch64）**。按本文走完，站点会跑在 `http://你的域名` 或 `http://公网IP`，后台 `/admin`。

## 0. 这台机器够不够

| 项目 | 结论 |
| --- | --- |
| 内存 | 构建 Next.js 峰值约 1.5 GB，运行约 300 MB，12 GB 有大量余量 |
| CPU | 2 核构建约 3–6 分钟，之后基本空闲 |
| 磁盘 | 镜像 1.5 GB + 构建缓存约 2 GB，默认 47 GB 引导卷够用 |
| 架构 | aarch64，**必须在实例上原生构建**，见第 7 节的坑 |

本项目没有平台相关的硬编码；`node:20-bookworm-slim` 官方提供 arm64 版本，Prisma 会在构建时自动下载对应架构的查询引擎。

## 1. 创建实例时的三个选择

- **镜像**：Ubuntu 22.04 或 24.04（aarch64）。默认用户 `ubuntu`，可 sudo。
  也可以用 Oracle Linux 9（默认用户 `opc`，用 firewalld），差异在第 2 节单独标注。
- **形状**：`VM.Standard.A1.Flex`，2 OCPU / 12 GB。
- **公网 IP**：建议**预留（Reserved）**。默认的临时 IP 在实例停止再启动后会变，绑了域名就会失效。

## 2. 两层防火墙都要开（Oracle 最常踩的坑）

控制台安全列表放行了，机器内部还有一层挡着。两层都通才能访问。

**第一层：VCN 安全列表**

控制台 → 网络 → VCN → 子网对应的 Security List → 添加入站规则：

| 源 | 协议 | 目标端口 |
| --- | --- | --- |
| `0.0.0.0/0` | TCP | 80 |
| `0.0.0.0/0` | TCP | 443 |

（22 端口通常已存在，别删。）

**第二层：系统防火墙**

Ubuntu 镜像用 iptables，且默认规则里有一条 REJECT，需要在最前面插入放行：

```bash
sudo iptables -I INPUT 1 -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 1 -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

Oracle Linux 用 firewalld：

```bash
sudo firewall-cmd --permanent --add-service=http --add-service=https
sudo firewall-cmd --reload
```

第 3 节的脚本会自动做完这一步。

## 3. 拉代码并准备宿主机

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/sollor525/packetwright.git /opt/packetwright
sudo chown -R $USER:$USER /opt/packetwright
cd /opt/packetwright

sudo bash deploy/oracle-arm/setup.sh
```

脚本做四件事：装 Docker 和 compose 插件、装 Nginx、放行 80/443、生成 `.env`（随机后台口令 + 会话密钥）并打印口令。

`.env` 内容形如：

```
ADMIN_PASSWORD="脚本生成，登录后台用"
SESSION_SECRET="openssl rand -hex 32 生成的 64 位串"
```

想自己指定口令，就在跑脚本前先把 `.env` 建好（脚本检测到已存在会跳过，不覆盖）。

## 4. 构建并启动

```bash
sudo docker compose up -d --build
sudo docker compose logs -f
```

首次启动的日志会依次出现：

```
[boot] 初始化数据库: /app/data/site.db
...
[boot] 复用已有数据库: /app/data/site.db      # 这是第二次启动的样子
▲ Next.js 15.x  - Local: http://0.0.0.0:3000
```

确认本机能通：

```bash
curl -I http://127.0.0.1:3000/        # 期望 HTTP/1.1 200 OK
```

此时数据落在宿主机 `/opt/packetwright/data/site.db`，容器重建不会丢。

> `docker-compose.yml` 里端口写的是 `127.0.0.1:3000:3000`，只监听本机，由 Nginx 对外。这是有意的，不要改成 `0.0.0.0` 暴露到公网。

## 5. Nginx 反向代理

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/conf.d/packetwright.conf
sudo nano /etc/nginx/conf.d/packetwright.conf     # 改 server_name
sudo nginx -t && sudo systemctl reload nginx
```

`server_name` 填你的域名；暂时没有域名就先填公网 IP，用 `http://IP` 访问。

配置里两项不能删：

- `proxy_set_header X-Forwarded-Proto $scheme;` —— 后台登录 cookie 是否带 `secure` 靠这个头判断，删了会导致 HTTPS 下登录异常。
- `client_max_body_size 20m;` —— 导入 HTML 报告时请求体可能到 12 MB。

## 6. 域名与 HTTPS

1. 域名 A 记录指向预留的公网 IP。
2. 签发证书并自动改写 Nginx 配置：

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
```

3. 验证自动续期：`sudo certbot renew --dry-run`。

没有域名也能用，直接 `http://公网IP`。此时 cookie 不带 `secure`，登录是正常的。

## 7. 三个必须知道的坑

**① 不能在 x86 机器上构建好再传过去**

镜像里的 Prisma 查询引擎和 Node 原生模块是按构建机架构下载的。在 Windows/Intel 上 `docker build` 再 `docker save` 搬到 ARM，会报 `exec format error` 或 Prisma 引擎找不到。一定要在实例上执行 `docker compose up -d --build`。

安全列表的**出站**默认全通，拉 npm 包和 apt 源没问题；如果你的安全列表被改成默认拒绝，需要放行出站 80/443 与 53。

**② 拉不到基础镜像**

OCI 海外区域直连 Docker Hub 一般没问题。若遇到 `auth.docker.io ... Bad Gateway` 或超时，先走镜像源再打标签，Dockerfile 不用改：

```bash
sudo docker pull docker.m.daocloud.io/library/node:20-bookworm-slim
sudo docker tag  docker.m.daocloud.io/library/node:20-bookworm-slim node:20-bookworm-slim
sudo docker compose up -d --build
```

**③ 内存够用但别同时跑别的构建**

2 核机器上 `docker build` 会和站点抢 CPU，构建期间访问会变慢，属正常。真要避免，可以在低峰期 `up -d --build`。

## 8. 日常运维

在 `/opt/packetwright` 下执行：

| 操作 | 命令 |
| --- | --- |
| 启停 | `sudo docker compose up -d` / `sudo docker compose stop` |
| 重启 | `sudo docker compose restart` |
| 日志 | `sudo docker compose logs -f --tail 100` |
| 改内容 | 直接进 `/admin`，不用重启 |
| 升级代码 | `git pull && sudo docker compose up -d --build` |
| 进容器排查 | `sudo docker compose exec site sh` |
| 手工补种子 | `sudo docker compose exec site npx tsx prisma/seed.ts` |

**停掉实例前**先 `sudo docker compose stop`，避免 SQLite 写入被硬切断。

## 9. 备份

SQLite 是单文件，备份就是复制文件。运行中直接 `cp` 可能撞上写入，所以先停再拷：

`/opt/packetwright/backup.sh`：

```bash
#!/usr/bin/env bash
set -e
cd /opt/packetwright
mkdir -p backups
docker compose stop site >/dev/null
cp data/site.db "backups/site-$(date +%F-%H%M).db"
docker compose start site >/dev/null
# 只留最近 14 份
ls -1t backups/site-*.db | tail -n +15 | xargs -r rm -f
```

```bash
chmod +x /opt/packetwright/backup.sh
sudo crontab -e
# 每天 3:20 备份（写进 root 的定时任务，脚本里就不用 sudo 了）
20 3 * * * /opt/packetwright/backup.sh >> /var/log/packetwright-backup.log 2>&1
```

脚本里的 `docker compose` 没加 `sudo`，所以定时任务要挂在 root 下。`data/site.db` 由容器以 root 身份创建，普通用户直接 `cp` 会权限不足——这也是挂 root 定时任务更省事的原因。

恢复：`sudo docker compose stop site && sudo cp backups/site-2026-12-03-0320.db data/site.db && sudo docker compose start site`。

## 10. 排错对照表

| 现象 | 原因与处理 |
| --- | --- |
| 浏览器打不开、`curl 公网IP` 超时 | 逐层查：`curl 127.0.0.1:3000` 通说明应用没问题；再看安全列表 + 系统 iptables/firewalld |
| 502 Bad Gateway | 容器没起来。`sudo docker compose logs --tail 50` 看构建或启动报错 |
| 登录成功又跳回登录页 | Nginx 缺 `X-Forwarded-Proto`；或系统时间不对（`timedatectl` 确认已同步） |
| 导入文档报 413 | `client_max_body_size` 没生效，改完 `nginx -t && reload` |
| `exec format error` | 镜像不是在本机 ARM 上构建的，重新 `up -d --build` |
| Prisma 报找不到查询引擎 | 同上；另外确认 `DATABASE_URL` 指向 `/app/data/site.db` |
| 磁盘告警 | `docker system prune -af` 清掉旧镜像层（会删掉未使用的镜像，确认后再执行） |

## 11. 关于这套配置的验证程度

本次给出的步骤基于项目现有的 `Dockerfile` / `docker-compose.yml` / `deploy/nginx.conf.example`，其中 compose 与入口脚本已在 x86 Docker 上实测通过（建库、种子、登录、数据卷复用）。**ARM 环境下我无法在本机复现**，第 4 节的首次构建是真正的验证点；若报错多数集中在第 7 节列的两类问题，按表处理即可。
