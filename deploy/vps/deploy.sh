#!/usr/bin/env bash
# Installs a release built by scripts/package-vps.mjs. Runs on the VPS as user "deploy"
# (called by .github/workflows/deploy-vps.yml, or by hand).
#
#   /opt/it-tool-hub/bin/deploy.sh <archive.tar.gz> [release-name]
#   /opt/it-tool-hub/bin/deploy.sh --rollback          ← go back to the previous release
#
# Steps: extract → backup database → prisma migrate deploy → switch "current" symlink → restart → health check.
# If the health check fails, the previous release is restored automatically (migrations are NOT reverted,
# so keep schema changes backward compatible, as described in docs/DEPLOY-VERCEL.md).
set -euo pipefail

APP_DIR=/opt/it-tool-hub
SERVICE=it-tool-hub
APP_BIND="$(sed -n 's/^APP_BIND="\{0,1\}\([0-9.]*\)"\{0,1\}$/\1/p' "$APP_DIR/shared/.env" 2>/dev/null | head -n1)"
HEALTH_URL="http://${APP_BIND:-127.0.0.1}:3000/api/health"
KEEP_RELEASES=5

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mLỖI: %s\033[0m\n' "$*" >&2; exit 1; }

health_ok() {
  for _ in $(seq 1 45); do
    if curl -fsS --max-time 5 "$HEALTH_URL" 2>/dev/null | grep -q '"status":"ok"'; then return 0; fi
    sleep 2
  done
  return 1
}

switch_to() {
  ln -sfn "$1" "$APP_DIR/current.new"
  mv -Tf "$APP_DIR/current.new" "$APP_DIR/current"
  sudo /usr/bin/systemctl restart "$SERVICE"
}

cd "$APP_DIR"
PREVIOUS="$(readlink -f "$APP_DIR/current" 2>/dev/null || true)"
[[ -d "$PREVIOUS" ]] || PREVIOUS=""   # first deploy (or a broken link): nothing to roll back to

if [[ "${1:-}" == "--rollback" ]]; then
  TARGET="$(ls -1dt "$APP_DIR"/releases/*/ 2>/dev/null | sed 's:/$::' | grep -vx "$PREVIOUS" | head -n1 || true)"
  [[ -n "$TARGET" ]] || die "Không có bản phát hành nào khác để quay lại."
  log "Quay lại $(basename "$TARGET")"
  switch_to "$TARGET"
  health_ok && { echo "✓ Đã quay lại $(basename "$TARGET")"; exit 0; }
  die "Bản cũ cũng không khỏe. Xem log: journalctl -u $SERVICE -n 100"
fi

ARCHIVE="${1:-}"
[[ -f "$ARCHIVE" ]] || die "Cách dùng: deploy.sh <archive.tar.gz> [release-name]  |  deploy.sh --rollback"
NAME="$(date +%Y%m%d-%H%M%S)-$(echo "${2:-manual}" | tr -c 'A-Za-z0-9._-' '_')"
RELEASE="$APP_DIR/releases/$NAME"

log "Giải nén $NAME"
mkdir -p "$RELEASE"
tar -xzf "$ARCHIVE" -C "$RELEASE"
[[ -f "$RELEASE/server.js" ]] || { rm -rf "$RELEASE"; die "Archive không có server.js (không phải bản build standalone)."; }
# Next.js writes its image/fetch cache at runtime; the release folder itself stays read-only for the app user.
rm -rf "$RELEASE/.next/cache"
ln -s "$APP_DIR/shared/next-cache" "$RELEASE/.next/cache"
chmod -R a+rX "$RELEASE"

set -a
# shellcheck disable=SC1091
. "$APP_DIR/shared/.env"
set +a

log "Sao lưu database trước khi migrate"
"$APP_DIR/bin/backup.sh" pre-deploy

log "Áp migration (prisma migrate deploy)"
(cd "$RELEASE/tools" && ./node_modules/.bin/prisma migrate deploy)

log "Chuyển sang bản mới và khởi động lại"
switch_to "$RELEASE"

if health_ok; then
  echo "✓ $NAME đang chạy: $HEALTH_URL"
else
  echo "Bản mới không vượt qua health check. Log gần nhất:" >&2
  journalctl -u "$SERVICE" -n 40 --no-pager >&2 || true
  if [[ -n "$PREVIOUS" && -d "$PREVIOUS" ]]; then
    log "Tự quay lại bản trước: $(basename "$PREVIOUS")"
    switch_to "$PREVIOUS"
    health_ok && echo "✓ Đã quay lại $(basename "$PREVIOUS") (database giữ migration mới)." >&2
  fi
  die "Deploy $NAME thất bại."
fi

log "Dọn dẹp (giữ $KEEP_RELEASES bản gần nhất)"
CURRENT="$(readlink -f "$APP_DIR/current")"
ls -1dt "$APP_DIR"/releases/*/ | sed 's:/$::' | tail -n +$((KEEP_RELEASES + 1)) | while read -r old; do
  [[ "$old" == "$CURRENT" ]] || rm -rf "$old"
done
rm -f "$ARCHIVE"
find "$APP_DIR/incoming" -type f -mtime +2 -delete 2>/dev/null || true
echo "✓ Xong."
