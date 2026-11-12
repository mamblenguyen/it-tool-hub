#!/usr/bin/env bash
# Database backup (pg_dump, custom format). Runs as user "deploy".
#   backup.sh daily        ← systemd timer it-tool-hub-backup.timer (02:30 every day)
#   backup.sh pre-deploy   ← deploy.sh, right before migrations
#   backup.sh manual       ← by hand
#
# Local copies: /opt/it-tool-hub/backups (BACKUP_KEEP_DAYS days, pre-deploy copies: last 5).
# Off-site copy: set BACKUP_RCLONE_REMOTE in /opt/it-tool-hub/shared/.env (e.g. "gdrive:hub-backups") after `rclone config`.
# A backup that only lives on the same VPS does not survive the VPS being lost: configure the off-site copy.
set -euo pipefail

APP_DIR=/opt/it-tool-hub
DIR="$APP_DIR/backups"
KIND="${1:-manual}"

set -a
# shellcheck disable=SC1091
. "$APP_DIR/shared/.env"
set +a
: "${DATABASE_URL:?DATABASE_URL chưa được đặt trong $APP_DIR/shared/.env}"

mkdir -p "$DIR"
umask 077
FILE="$DIR/hub-$KIND-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$FILE.part"
mv "$FILE.part" "$FILE"
echo "✓ Backup: $FILE ($(du -h "$FILE" | cut -f1))"

# retention
find "$DIR" -name 'hub-daily-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-7}" -delete
find "$DIR" -name 'hub-manual-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-7}" -delete
ls -1t "$DIR"/hub-pre-deploy-*.dump 2>/dev/null | tail -n +6 | xargs -r rm -f

if [[ -n "${BACKUP_RCLONE_REMOTE:-}" && "$KIND" != "pre-deploy" ]]; then
  if command -v rclone >/dev/null; then
    rclone copy "$FILE" "$BACKUP_RCLONE_REMOTE" && echo "✓ Đã đẩy lên $BACKUP_RCLONE_REMOTE"
    # keep 30 days off-site
    rclone delete --min-age 30d --include 'hub-*.dump' "$BACKUP_RCLONE_REMOTE" || true
  else
    echo "Cảnh báo: BACKUP_RCLONE_REMOTE đã đặt nhưng chưa cài rclone (sudo apt install rclone)." >&2
  fi
fi
