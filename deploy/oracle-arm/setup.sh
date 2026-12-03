#!/usr/bin/env bash
# 在 Oracle Cloud ARM 实例上准备宿主机环境（不改项目代码）
# 用法：在项目根目录执行  sudo bash deploy/oracle-arm/setup.sh
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_DIR"

echo "==> 架构检查"
ARCH="$(uname -m)"
echo "    $ARCH"
if [ "$ARCH" != "aarch64" ] && [ "$ARCH" != "arm64" ]; then
  echo "    提示：当前不是 ARM 机器，脚本仍可执行，但本项目在 ARM 上应原生构建。"
fi

# ---------- 1. Docker ----------
if command -v docker >/dev/null 2>&1; then
  echo "==> Docker 已安装：$(docker --version)"
else
  echo "==> 安装 Docker（含 compose 插件）"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true

# 让当前用户免 sudo 调用 docker（需要重新登录才生效）
TARGET_USER="${SUDO_USER:-$USER}"
if [ "$TARGET_USER" != "root" ]; then
  usermod -aG docker "$TARGET_USER" 2>/dev/null || true
  echo "    已把 $TARGET_USER 加入 docker 组，重新登录后可不加 sudo"
fi

# ---------- 2. 系统防火墙放行 80/443 ----------
echo "==> 放行 80/443（系统层）"
if systemctl is-active --quiet firewalld 2>/dev/null; then
  firewall-cmd --permanent --add-service=http >/dev/null
  firewall-cmd --permanent --add-service=https >/dev/null
  firewall-cmd --reload >/dev/null
  echo "    firewalld：已放行 http/https"
elif command -v iptables >/dev/null 2>&1; then
  for port in 80 443; do
    iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null \
      || iptables -I INPUT 1 -p tcp --dport "$port" -j ACCEPT
  done
  # 持久化：Oracle 的 Ubuntu 镜像默认带 netfilter-persistent
  if command -v netfilter-persistent >/dev/null 2>&1; then
    netfilter-persistent save >/dev/null 2>&1 || true
  elif command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent >/dev/null 2>&1 || true
    netfilter-persistent save >/dev/null 2>&1 || true
  fi
  echo "    iptables：已放行 80/443 并保存"
else
  echo "    警告：没找到 firewalld 或 iptables，请手动确认系统防火墙"
fi

# ---------- 3. Nginx ----------
if command -v nginx >/dev/null 2>&1; then
  echo "==> Nginx 已安装"
else
  echo "==> 安装 Nginx"
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -y >/dev/null
    apt-get install -y nginx >/dev/null
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y nginx >/dev/null
  fi
  systemctl enable --now nginx >/dev/null 2>&1 || true
fi

# ---------- 4. 生成 .env（已存在则跳过，不覆盖你的口令）----------
if [ -f "$REPO_DIR/.env" ]; then
  echo "==> .env 已存在，保持不变"
else
  echo "==> 生成 .env"
  SECRET="$(openssl rand -hex 32)"
  PASSWORD="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)"
  cat > "$REPO_DIR/.env" <<ENVEOF
# ---------- 数据库 ----------
# 容器内由 docker-compose.yml 覆盖为 file:/app/data/site.db
DATABASE_URL="file:./dev.db"

# ---------- 后台登录 ----------
ADMIN_PASSWORD="$PASSWORD"

# ---------- 会话签名密钥 ----------
SESSION_SECRET="$SECRET"
ENVEOF
  chmod 600 "$REPO_DIR/.env"
  OWNER="${SUDO_USER:-root}"
  chown "$OWNER" "$REPO_DIR/.env" 2>/dev/null || true
  echo "    后台口令：$PASSWORD"
  echo "    已写入 $REPO_DIR/.env（权限 600），请记下来，登录时会用到"
fi

mkdir -p "$REPO_DIR/data" "$REPO_DIR/backups"
OWNER="${SUDO_USER:-root}"
chown -R "$OWNER" "$REPO_DIR/data" "$REPO_DIR/backups" 2>/dev/null || true

cat <<'NEXT'

==> 宿主机准备完成。接下来：
    1) sudo docker compose up -d --build
    2) sudo docker compose logs -f          # 看到 "初始化数据库" 即正常
    3) 配置 Nginx：见 deploy/oracle-arm/README.md 第 5 节

    别忘了在 Oracle 控制台的 VCN 安全列表里放行入站 TCP 80 / 443。
NEXT
