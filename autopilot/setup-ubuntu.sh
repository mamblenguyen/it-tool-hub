#!/usr/bin/env bash
# Cài Autopilot trên Ubuntu 22.04/24.04 (x86 hoặc ARM). Chạy bằng root, 1 lệnh:
#   bash setup-ubuntu.sh
# Chế độ worker nối với IT Tool Hub (khuyến nghị):
#   HUB_URL="https://<domain-hub>" HUB_WORKER_TOKEN="<token>" bash setup-ubuntu.sh
# Không đặt HUB_URL = chế độ local (dashboard riêng nghe ở 127.0.0.1:4777).
# Tuỳ chọn: GIT_NAME="Tên" GIT_EMAIL="mail" TAILSCALE=1
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "Hãy chạy bằng root (sudo -i)"; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)"
cd /   # tài khoản 'autopilot' không đọc được /root, nên đừng đứng trong đó
APP_USER=autopilot
APP=/opt/autopilot
DATA=/var/lib/autopilot

for f in server.mjs runner.mjs store.mjs ui.html worker.mjs updater.mjs news.mjs; do
  [ -f "$SRC/$f" ] || { echo "Thiếu $SRC/$f — hãy upload cả thư mục autopilot/"; exit 1; }
done

echo "==> Gói cơ bản"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git build-essential ufw nginx unzip

echo "==> Swap 2GB (nếu chưa có)"
if [ -z "$(swapon --show --noheadings)" ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf
  sysctl -p /etc/sysctl.d/99-swap.conf >/dev/null
else
  echo "Đã có swap, bỏ qua"
fi

echo "==> Node 22"
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "==> GitHub CLI (gh)"
if ! command -v gh >/dev/null; then
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli-archive-keyring.gpg
  chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
    > /etc/apt/sources.list.d/github-cli.list
  apt-get update -y
  apt-get install -y gh
fi

echo "==> Tài khoản riêng '$APP_USER' (tách khỏi root và các web thật)"
id "$APP_USER" >/dev/null 2>&1 || useradd -m -s /bin/bash "$APP_USER"
sudo -u "$APP_USER" git config --global user.name "${GIT_NAME:-Autopilot}"
sudo -u "$APP_USER" git config --global user.email "${GIT_EMAIL:-autopilot@localhost}"

echo "==> Claude Code CLI"
if ! sudo -u "$APP_USER" bash -lc 'command -v claude || test -x ~/.local/bin/claude' >/dev/null 2>&1; then
  sudo -u "$APP_USER" bash -c 'curl -fsSL https://claude.ai/install.sh | bash' \
    || npm install -g @anthropic-ai/claude-code
fi

echo "==> Cài mã Autopilot"
mkdir -p "$APP" "$DATA"
for f in server.mjs runner.mjs store.mjs ui.html worker.mjs updater.mjs news.mjs; do cp "$SRC/$f" "$APP/$f"; done
chown -R "$APP_USER":"$APP_USER" "$APP" "$DATA"

if [ -n "${HUB_URL:-}" ] && [ -n "${HUB_WORKER_TOKEN:-}" ]; then
echo "==> Dịch vụ worker nối với hub: $HUB_URL"
# token nằm trong file chỉ root đọc được; systemd nạp rồi mới hạ quyền xuống tài khoản autopilot
install -m 600 /dev/null /etc/autopilot-worker.env
printf 'HUB_URL=%s\nHUB_WORKER_TOKEN=%s\n' "$HUB_URL" "$HUB_WORKER_TOKEN" > /etc/autopilot-worker.env
cat > /etc/systemd/system/autopilot-worker.service <<EOF
[Unit]
Description=Autopilot worker (nối với IT Tool Hub)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$APP
EnvironmentFile=/etc/autopilot-worker.env
Environment=PATH=/home/$APP_USER/.local/bin:/usr/local/bin:/usr/bin:/bin
Environment=AUTOPILOT_DATA=$DATA
ExecStart=/usr/bin/node $APP/worker.mjs
Restart=always
RestartSec=5
# không để worker ăn hết RAM làm chết các web đang chạy
MemoryMax=3G

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl disable --now autopilot 2>/dev/null || true
systemctl enable --now autopilot-worker
else
echo "==> Dịch vụ systemd chế độ local (chỉ nghe 127.0.0.1, tự chạy lại khi lỗi/khởi động)"
cat > /etc/systemd/system/autopilot.service <<EOF
[Unit]
Description=Autopilot
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$APP
Environment=PATH=/home/$APP_USER/.local/bin:/usr/local/bin:/usr/bin:/bin
Environment=AUTOPILOT_DATA=$DATA
Environment=AUTOPILOT_HOST=127.0.0.1
Environment=AUTOPILOT_PORT=4777
ExecStart=/usr/bin/node $APP/server.mjs
Restart=always
RestartSec=5
# không để Autopilot ăn hết RAM làm chết các web đang chạy
MemoryMax=3G

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now autopilot
fi

echo "==> Tường lửa (SSH + web)"
# mở đúng cổng SSH đang dùng (có thể khác 22) để không tự khoá mình
SSH_PORTS="$(ss -tlnp 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]}' | sort -u)"
SSH_PORTS="${SSH_PORTS:-22}"
for p in $SSH_PORTS; do ufw allow "$p"/tcp; done
ufw allow 22/tcp
echo "Đã mở cổng SSH: $SSH_PORTS"
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

if [ "${TAILSCALE:-0}" = 1 ]; then
  echo "==> Tailscale"
  curl -fsSL https://tailscale.com/install.sh | sh
fi

sleep 2
cat <<EOF

================ XONG ================
Việc còn lại (làm 1 lần):
 1) Đăng nhập Claude bằng seat của bạn:
      sudo -u $APP_USER -i claude        (làm theo hướng dẫn, xong gõ /exit)
 2) Đăng nhập GitHub để push và tạo PR:
      sudo -u $APP_USER -i gh auth login
 3) Lấy link dashboard (có token):
      journalctl -u autopilot -n 20 --no-pager | grep token
 4) Mở dashboard từ máy bạn qua SSH tunnel:
      ssh -L 4777:127.0.0.1:4777 root@<IP-server>
    rồi mở http://localhost:4777/?token=...
 5) Thêm repo: clone vào /home/$APP_USER/ (gh repo clone ...) rồi dán đường dẫn vào dashboard.
Xem log:  journalctl -u autopilot -f
EOF
