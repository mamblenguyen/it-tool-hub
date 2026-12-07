#!/usr/bin/env bash
# One-time setup of an Ubuntu 22.04 / 24.04 VPS for IT Tool Hub (app + PostgreSQL on the same machine).
# Safe to run again: existing database, password and .env are kept.
#
#   sudo bash setup-server.sh <domain> [email-for-https] [--harden-ssh]
#   sudo bash setup-server.sh hub.congty.vn it@congty.vn
#   sudo bash setup-server.sh hub2.congty.vn --shared-host   ← máy đã chạy dịch vụ khác (n8n...) và đã có reverse proxy:
#                                                              không cài Caddy / không đổi tường lửa / SSH, giảm RAM cho app + PostgreSQL
#   thêm --bind=172.18.0.1 khi reverse proxy chạy trong Docker (app nghe trên IP gateway Docker thay vì 127.0.0.1)
#
# Installs: swap, firewall (22/80/443), fail2ban, automatic security updates, Node.js 22, PostgreSQL 17,
# Caddy (HTTPS reverse proxy), systemd service, daily database backup. See docs/DEPLOY-VPS.md.
set -euo pipefail

DOMAIN="${1:-}"
ACME_EMAIL="${2:-}"
HARDEN_SSH="no"
SHARED_HOST="no"
APP_BIND="127.0.0.1"   # --bind=IP: địa chỉ app nghe (reverse proxy trong Docker cần IP gateway của mạng Docker, vd 172.18.0.1)
for arg in "$@"; do
  [[ "$arg" == --bind=* ]] && APP_BIND="${arg#--bind=}"
  [[ "$arg" == "--harden-ssh" ]] && HARDEN_SSH="yes"
  [[ "$arg" == "--shared-host" ]] && SHARED_HOST="yes"
done
[[ "$ACME_EMAIL" == --* ]] && ACME_EMAIL=""
[[ "$APP_BIND" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "LỖI: --bind phải là địa chỉ IPv4" >&2; exit 1; }
[[ "$SHARED_HOST" == "yes" && "$HARDEN_SSH" == "yes" ]] && die_early="--shared-host không đi cùng --harden-ssh (không đụng vào cấu hình SSH của máy dùng chung)"
[[ -z "${die_early:-}" ]] || { echo "LỖI: $die_early" >&2; exit 1; }

APP_DIR=/opt/it-tool-hub
APP_USER=hub          # runs the Node.js server (no login shell)
DEPLOY_USER=deploy    # SSH user used by GitHub Actions to upload releases
DB_NAME=it_tool_hub
DB_USER=hub
PG_VERSION=17
NODE_MAJOR=22
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mLỖI: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "Chạy bằng root: sudo bash setup-server.sh <domain> [email]"
[[ -n "$DOMAIN" && "$DOMAIN" != --* ]] || die "Thiếu tên miền. Ví dụ: sudo bash setup-server.sh hub.congty.vn it@congty.vn"
. /etc/os-release
[[ "$ID" == "ubuntu" && ( "$VERSION_ID" == "22.04" || "$VERSION_ID" == "24.04" ) ]] || die "Chỉ hỗ trợ Ubuntu 22.04 / 24.04 (máy này: $PRETTY_NAME)"
for f in deploy.sh backup.sh restore.sh Caddyfile.template it-tool-hub.service postgresql-hub.conf; do
  [[ -f "$SRC_DIR/$f" ]] || die "Thiếu file $f cạnh setup-server.sh (hãy copy cả thư mục deploy/vps lên máy chủ)"
done
export DEBIAN_FRONTEND=noninteractive

log "Cập nhật hệ thống và cài gói cơ bản"
apt-get update -y
apt-get upgrade -y
apt-get install -y curl ca-certificates gnupg lsb-release ufw fail2ban unattended-upgrades openssl rsync tar jq

log "Múi giờ Asia/Ho_Chi_Minh"
timedatectl set-timezone Asia/Ho_Chi_Minh || true

SWAP_GB=4; [[ "$SHARED_HOST" == "yes" ]] && SWAP_GB=2
log "Swap ${SWAP_GB}GB (tránh hết RAM khi cài đặt / cao điểm)"
if ! swapon --show | grep -q .; then
  fallocate -l "${SWAP_GB}G" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=$((SWAP_GB * 1024))
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-hub-swap.conf
  sysctl -p /etc/sysctl.d/99-hub-swap.conf
else
  echo "Đã có swap, bỏ qua."
fi

log "Giới hạn dung lượng log hệ thống (journald 500MB)"
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=500M\n' > /etc/systemd/journald.conf.d/99-hub.conf
systemctl restart systemd-journald

log "Tự động cài bản vá bảo mật"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable --now unattended-upgrades

log "Node.js $NODE_MAJOR"
if ! command -v node >/dev/null || [[ "$(node -v)" != v${NODE_MAJOR}.* ]]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
node -v

log "PostgreSQL $PG_VERSION (kho chính thức apt.postgresql.org)"
if [[ ! -d /etc/postgresql/$PG_VERSION ]]; then
  install -d /usr/share/postgresql-common/pgdg
  curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
  echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list
  apt-get update -y
  apt-get install -y "postgresql-$PG_VERSION"
fi
install -m 644 "$SRC_DIR/postgresql-hub.conf" "/etc/postgresql/$PG_VERSION/main/conf.d/hub.conf"
if [[ "$SHARED_HOST" == "yes" ]]; then
  # Máy dùng chung với dịch vụ khác: chỉ cho PostgreSQL phần RAM nhỏ
  sed -i -e 's/^max_connections = .*/max_connections = 30/' -e 's/^shared_buffers = .*/shared_buffers = 256MB/'          -e 's/^effective_cache_size = .*/effective_cache_size = 1GB/' -e 's/^maintenance_work_mem = .*/maintenance_work_mem = 64MB/'          -e 's/^work_mem = .*/work_mem = 4MB/' "/etc/postgresql/$PG_VERSION/main/conf.d/hub.conf"
fi
systemctl restart postgresql
systemctl enable postgresql

log "Tài khoản hệ thống: $APP_USER (chạy app), $DEPLOY_USER (deploy qua SSH)"
id "$APP_USER" >/dev/null 2>&1 || adduser --system --group --home "$APP_DIR" --no-create-home --shell /usr/sbin/nologin "$APP_USER"
id "$DEPLOY_USER" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$DEPLOY_USER"
usermod -aG systemd-journal "$DEPLOY_USER"   # deploy.sh shows the app log when a release fails
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
touch "/home/$DEPLOY_USER/.ssh/authorized_keys"
chown "$DEPLOY_USER:$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh/authorized_keys"
chmod 600 "/home/$DEPLOY_USER/.ssh/authorized_keys"

log "Thư mục ứng dụng $APP_DIR"
install -d -m 755 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR" "$APP_DIR/releases" "$APP_DIR/incoming" "$APP_DIR/bin" "$APP_DIR/shared"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR/backups"
install -d -m 755 -o "$APP_USER" -g "$APP_USER" "$APP_DIR/shared/next-cache"
for f in deploy.sh backup.sh restore.sh; do install -m 755 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$SRC_DIR/$f" "$APP_DIR/bin/$f"; done

log "Database $DB_NAME"
ENV_FILE="$APP_DIR/shared/.env"
if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
  echo "Role $DB_USER đã tồn tại, giữ nguyên mật khẩu."
  [[ -f "$ENV_FILE" ]] || die "Role $DB_USER đã có nhưng thiếu $ENV_FILE. Tạo lại file này với DATABASE_URL đúng mật khẩu."
else
  DB_PASS="$(openssl rand -hex 24)"   # hex only: safe inside a URL and inside the .env file
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE $DB_USER LOGIN PASSWORD '$DB_PASS'"
  [[ -f "$ENV_FILE" ]] && mv "$ENV_FILE" "$ENV_FILE.bak-$(date +%s)"
fi
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 || sudo -u postgres createdb -O "$DB_USER" "$DB_NAME"

if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<EOF
# IT Tool Hub (VPS). Đọc bởi systemd (it-tool-hub.service), deploy.sh và backup.sh.
# Chỉ dùng dạng KEY="value" (không có \$ hay dấu cách ngoài ngoặc kép).
DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/$DB_NAME"
SITE_URL="https://$DOMAIN"
DATABASE_POOL_SIZE="10"
TRYIT_ALLOWED_HOSTS=""

# Địa chỉ app nghe (deploy.sh dùng để health check). Đổi thì sửa luôn HOSTNAME trong it-tool-hub.service
APP_BIND="$APP_BIND"

# Sao lưu (backup.sh): số ngày giữ bản sao trên máy, và remote rclone để đẩy bản sao ra ngoài (vd: gdrive:hub-backups)
BACKUP_KEEP_DAYS="7"
BACKUP_RCLONE_REMOTE=""
EOF
fi
chown "$DEPLOY_USER:$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

log "Dịch vụ systemd it-tool-hub"
install -m 644 "$SRC_DIR/it-tool-hub.service" /etc/systemd/system/it-tool-hub.service
sed -i "s/^Environment=HOSTNAME=.*/Environment=HOSTNAME=$APP_BIND/" /etc/systemd/system/it-tool-hub.service
if [[ "$SHARED_HOST" == "yes" ]]; then
  sed -i -e 's/--max-old-space-size=1024/--max-old-space-size=640/' -e 's/^MemoryHigh=.*/MemoryHigh=800M/' -e 's/^MemoryMax=.*/MemoryMax=1100M/' /etc/systemd/system/it-tool-hub.service
fi
cat > /etc/systemd/system/it-tool-hub-backup.service <<EOF
[Unit]
Description=IT Tool Hub - database backup
After=postgresql.service

[Service]
Type=oneshot
User=$DEPLOY_USER
ExecStart=$APP_DIR/bin/backup.sh daily
EOF
cat > /etc/systemd/system/it-tool-hub-backup.timer <<'EOF'
[Unit]
Description=IT Tool Hub - daily database backup at 02:30

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable it-tool-hub.service
systemctl enable --now it-tool-hub-backup.timer

log "Quyền cho $DEPLOY_USER: chỉ được khởi động lại / dừng dịch vụ"
cat > /etc/sudoers.d/it-tool-hub <<EOF
$DEPLOY_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart it-tool-hub, /usr/bin/systemctl start it-tool-hub, /usr/bin/systemctl stop it-tool-hub, /usr/bin/systemctl is-active it-tool-hub
EOF
chmod 440 /etc/sudoers.d/it-tool-hub
visudo -cf /etc/sudoers.d/it-tool-hub

if [[ "$SHARED_HOST" == "yes" ]]; then
  log "Bỏ qua Caddy / tường lửa / fail2ban (--shared-host): dùng reverse proxy có sẵn trên máy"
  if [[ "$APP_BIND" != "127.0.0.1" ]] && command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    # Chỉ mạng Docker (reverse proxy trong container) được gọi tới app; Internet không vào được cổng 3000
    ufw allow from "${APP_BIND%.*}.0/16" to "$APP_BIND" port 3000 proto tcp
  fi
else
log "Caddy (HTTPS tự động, reverse proxy tới 127.0.0.1:3000)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi
GLOBAL_OPTS="admin localhost:2019"   # Caddy's default, so the block is never empty
[[ -n "$ACME_EMAIL" ]] && GLOBAL_OPTS="email $ACME_EMAIL"
sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__GLOBAL_OPTIONS__|$GLOBAL_OPTS|g" "$SRC_DIR/Caddyfile.template" > /etc/caddy/Caddyfile
install -d -o caddy -g caddy /var/log/caddy
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl enable caddy
systemctl reload caddy || systemctl restart caddy

log "Tường lửa: chỉ mở SSH, 80, 443"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

log "fail2ban (chặn dò mật khẩu SSH)"
systemctl enable --now fail2ban
fi

if [[ "$HARDEN_SSH" == "yes" ]]; then
  log "Tắt đăng nhập SSH bằng mật khẩu"
  if [[ -s /root/.ssh/authorized_keys || -n "$(find /home -maxdepth 3 -path '*/.ssh/authorized_keys' -size +0 2>/dev/null)" ]]; then
    printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/99-hub.conf
    sshd -t && systemctl reload ssh
  else
    echo "BỎ QUA: chưa có SSH key nào trong authorized_keys, tắt mật khẩu lúc này sẽ khóa bạn ra ngoài."
  fi
fi

cat <<EOF

$(printf '\033[1;32m')✓ Máy chủ đã sẵn sàng.$(printf '\033[0m')

Việc tiếp theo (chi tiết: docs/DEPLOY-VPS.md):
  1. DNS: trỏ bản ghi A của $DOMAIN về IP máy chủ này (Caddy tự cấp HTTPS khi DNS đúng).
  2. Thêm public key của GitHub Actions vào /home/$DEPLOY_USER/.ssh/authorized_keys
  3. Trên GitHub: đặt variables VPS_HOST / secrets VPS_SSH_KEY, VPS_KNOWN_HOSTS rồi chạy workflow "Deploy VPS".
     Known hosts của máy này (dán vào secret VPS_KNOWN_HOSTS):
$(ssh-keyscan -T 5 localhost 2>/dev/null | sed "s/^localhost/  <IP-hoặc-tên-miền>/" | grep -v '^#' || true)
  4. Sau lần deploy đầu tiên: tạo Super Admin (xem tài liệu, mục "Tạo Super Admin").

Thông tin database nằm trong $ENV_FILE (chỉ $DEPLOY_USER và $APP_USER đọc được).
EOF
