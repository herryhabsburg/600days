#!/usr/bin/env bash
# =============================================================================
# 600 天纪念站 · 上传服务一键安装/修复脚本（在服务器上运行）
#
# 用法（在服务器上，用 root 或 sudo）：
#   cd /var/www/600days
#   sudo bash deploy/install-api.sh
#
# 可选环境变量：
#   sudo EDIT_CODE=你们的暗号 PORT=3001 bash deploy/install-api.sh
#
# 它会：
#   1. 检查 Node.js 是否安装；
#   2. 建好 media/uploads、data 目录并给 www-data 写权限；
#   3. 按当前站点目录生成 /etc/systemd/system/600days-api.service；
#   4. 启动服务并做一次 /api/health 自检。
# =============================================================================
set -u

if [ "$(id -u)" -ne 0 ]; then
  echo "[错误] 请用 root 运行：sudo bash deploy/install-api.sh"
  exit 1
fi

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="$(command -v node || true)"
PORT="${PORT:-3001}"
EDIT_CODE="${EDIT_CODE:-600days}"

echo "=============================================="
echo " 站点目录：$APP_DIR"
echo " 端口：    $PORT"
echo " 暗号：    $EDIT_CODE"
echo "=============================================="

if [ -z "$NODE_BIN" ]; then
  echo "[错误] 没有找到 node，先安装 Node.js 18 或更高版本："
  echo "  Ubuntu / Debian："
  echo "    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -"
  echo "    sudo apt install -y nodejs"
  echo "  RHEL 系："
  echo "    sudo dnf module reset nodejs -y && sudo dnf module enable nodejs:20 -y && sudo dnf install -y nodejs"
  exit 1
fi

NODE_VERSION="$("$NODE_BIN" -v)"
echo "Node：$NODE_BIN（$NODE_VERSION）"

mkdir -p "$APP_DIR/media/uploads" "$APP_DIR/data"
chown -R www-data:www-data "$APP_DIR/media" "$APP_DIR/data"
chmod 755 "$APP_DIR/media" "$APP_DIR/media/uploads" "$APP_DIR/data"

echo "写入 systemd 服务：/etc/systemd/system/600days-api.service"
cat > /etc/systemd/system/600days-api.service <<EOF
[Unit]
Description=600days media api
After=network.target nginx.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=$APP_DIR
Environment=PORT=$PORT
Environment=SITE_ROOT=$APP_DIR
Environment=EDIT_CODE=$EDIT_CODE
Environment=MAX_UPLOAD_MB=200
ExecStart=$NODE_BIN $APP_DIR/server/server.js
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable 600days-api >/dev/null 2>&1
systemctl restart 600days-api
sleep 1

if ! systemctl is-active --quiet 600days-api; then
  echo "[错误] 服务没起来，下面是状态和日志："
  systemctl status 600days-api --no-pager || true
  journalctl -u 600days-api -n 40 --no-pager || true
  exit 1
fi

sleep 1
if command -v curl >/dev/null 2>&1; then
  HEALTH="$(curl -s --max-time 5 "http://127.0.0.1:$PORT/api/health" || true)"
elif command -v wget >/dev/null 2>&1; then
  HEALTH="$(wget -qO- --timeout=5 "http://127.0.0.1:$PORT/api/health" || true)"
else
  HEALTH=""
fi
echo "自检 /api/health：$HEALTH"

if echo "$HEALTH" | grep -q '"ok":true'; then
  echo ""
  echo "[成功] 上传服务已经跑起来了。"
  echo "  再自测一下公网接口："
  echo "    curl -s http://$(hostname -I | awk '{print $1}')/api/health"
  echo "  然后浏览器打开网站，试试换首页照片 / 上传照片 / 写心情。"
  echo ""
  echo "  数据会存在："
  echo "    照片视频：$APP_DIR/media/uploads/"
  echo "    心情清单：$APP_DIR/data/"
  echo ""
  echo "  以后改了暗号，重新运行："
  echo "    sudo EDIT_CODE=新暗号 bash deploy/install-api.sh"
else
  echo "[错误] 服务在跑，但 /api/health 没返回 ok。看日志："
  journalctl -u 600days-api -n 40 --no-pager || true
  exit 1
fi
