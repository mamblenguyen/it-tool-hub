#!/usr/bin/env bash
# Thay n8n cũ bằng một n8n MỚI, TRỐNG tại tên miền khác, trên cùng server (thư mục ~/n8n dùng Docker Compose + Caddy).
#
#   bash chuyen-n8n.sh n8n.mamblezone.click
#
# An toàn:
#  - Dữ liệu n8n cũ KHÔNG bị xóa: volume cũ giữ nguyên, thêm một file nén dự phòng trong ~/n8n-cu/.
#  - Không bao giờ chạy "docker compose down": mạng Docker (và gateway 172.18.0.1 mà Hub đang dùng) giữ nguyên.
#  - Caddy khởi động lại vài giây, trong lúc đó Hub tạm gián đoạn.
set -euo pipefail

DOMAIN="${1:-}"
DIR="$HOME/n8n"
NEW_VOLUME="hub-n8n-data"

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mLỖI: %s\033[0m\n' "$*" >&2; exit 1; }

[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Cách dùng: bash chuyen-n8n.sh <tên-miền-n8n-mới>"
cd "$DIR" 2>/dev/null || die "Không thấy thư mục $DIR"
[[ -f docker-compose.yml && -f .env && -f Caddyfile ]] || die "$DIR phải có docker-compose.yml, .env và Caddyfile"
grep -q '^N8N_DOMAIN=' .env || die "File .env không có dòng N8N_DOMAIN="
if grep -q "$NEW_VOLUME" docker-compose.yml; then die "Có vẻ đã chuyển rồi (docker-compose.yml đã dùng $NEW_VOLUME)"; fi
grep -qE '(^|[^-])n8n-data:' docker-compose.yml || die "Không thấy volume n8n-data trong docker-compose.yml, hãy gửi file cho người hỗ trợ"

log "Kiểm tra tên miền $DOMAIN trỏ về máy này"
MY_IP="$(curl -fsS --max-time 10 https://api.ipify.org)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')"
[[ -n "$DNS_IP" ]] || die "$DOMAIN chưa có bản ghi DNS. Tạo bản ghi A trỏ về $MY_IP rồi chạy lại."
[[ "$DNS_IP" == "$MY_IP" ]] || die "$DOMAIN đang trỏ về $DNS_IP, phải là $MY_IP"

STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$HOME/n8n-cu"
chmod 700 "$HOME/n8n-cu"

log "Lưu cấu hình cũ"
cp docker-compose.yml "$HOME/n8n-cu/docker-compose.$STAMP.yml"
cp .env "$HOME/n8n-cu/env.$STAMP"
cp Caddyfile "$HOME/n8n-cu/Caddyfile.$STAMP"

log "Dừng n8n cũ và nén dữ liệu của nó"
docker compose stop n8n
OLD_VOLUME="$(docker volume ls -q | grep -E '(^|_)n8n-data$' | grep -v "$NEW_VOLUME" | head -n1 || true)"
[[ -n "$OLD_VOLUME" ]] || { docker compose start n8n; die "Không tìm thấy volume dữ liệu cũ"; }
if ! docker run --rm -v "$OLD_VOLUME":/data:ro -v "$HOME/n8n-cu":/backup caddy:2-alpine tar -czf "/backup/data.$STAMP.tar.gz" -C /data .; then
  docker compose start n8n
  die "Không nén được dữ liệu cũ, đã bật lại n8n cũ"
fi
ls -lh "$HOME/n8n-cu/data.$STAMP.tar.gz"

log "Đổi sang dữ liệu mới và tên miền $DOMAIN"
sed -i -E "s/(^|[^-])n8n-data:/\1$NEW_VOLUME:/g" docker-compose.yml
sed -i "s|^N8N_DOMAIN=.*|N8N_DOMAIN=$DOMAIN|" .env
if ! docker compose config -q; then
  cp "$HOME/n8n-cu/docker-compose.$STAMP.yml" docker-compose.yml
  cp "$HOME/n8n-cu/env.$STAMP" .env
  docker compose start n8n
  die "Cấu hình mới không hợp lệ, đã khôi phục cấu hình cũ"
fi
docker compose up -d

log "Chờ n8n mới khởi động và Caddy cấp chứng chỉ"
for _ in $(seq 1 60); do
  if curl -fsS --max-time 5 -o /dev/null "https://$DOMAIN/healthz"; then READY=1; break; fi
  sleep 3
done
docker compose ps
HUB="$(curl -fsS --max-time 10 http://172.18.0.1:3000/api/health || true)"
echo "Hub: ${HUB:-KHÔNG PHẢN HỒI (kiểm tra: systemctl status it-tool-hub)}"
if [[ "${READY:-}" == "1" ]]; then
  echo "✓ n8n mới: https://$DOMAIN  (mở và tạo tài khoản chủ sở hữu ngay)"
else
  echo "n8n chưa trả lời qua HTTPS. Xem: docker compose logs --tail 60 caddy n8n"
fi
cat <<EOF

Dữ liệu n8n cũ vẫn còn: volume "$OLD_VOLUME" và $HOME/n8n-cu/data.$STAMP.tar.gz
Quay lại n8n cũ nếu cần:
  cd $DIR && cp $HOME/n8n-cu/docker-compose.$STAMP.yml docker-compose.yml && cp $HOME/n8n-cu/env.$STAMP .env && docker compose up -d
EOF
