#!/usr/bin/env bash
# Restores the database from a backup made by backup.sh. Runs as user "deploy".
#
#   /opt/it-tool-hub/bin/restore.sh /opt/it-tool-hub/backups/hub-daily-YYYYMMDD-HHMMSS.dump
#
# The app is stopped during the restore. A safety backup of the current data is taken first.
set -euo pipefail

APP_DIR=/opt/it-tool-hub
FILE="${1:-}"
[[ -f "$FILE" ]] || { echo "Cách dùng: restore.sh <file.dump>   (danh sách: ls -lt $APP_DIR/backups)" >&2; exit 1; }

set -a
# shellcheck disable=SC1091
. "$APP_DIR/shared/.env"
set +a

read -r -p "Ghi đè TOÀN BỘ dữ liệu hiện tại bằng $(basename "$FILE")? Gõ 'yes' để tiếp tục: " answer
[[ "$answer" == "yes" ]] || { echo "Đã hủy."; exit 1; }

"$APP_DIR/bin/backup.sh" manual
sudo /usr/bin/systemctl stop it-tool-hub
trap 'sudo /usr/bin/systemctl start it-tool-hub' EXIT
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL" "$FILE"
echo "✓ Đã khôi phục từ $FILE"
