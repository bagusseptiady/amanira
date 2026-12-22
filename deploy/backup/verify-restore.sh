#!/usr/bin/env bash
# Uji restore backup terenkripsi ke container PostgreSQL sementara (tanpa menyentuh database production).
# Pemakaian:
#   AGE_IDENTITY_FILE=/path/amanira-age-key.txt bash deploy/backup/verify-restore.sh [file.dump.age]
# Tanpa argumen: memakai file terbaru di BACKUP_DIR (default /var/backups/amanira).
set -Eeuo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/backups/amanira}"
AGE_IDENTITY_FILE="${AGE_IDENTITY_FILE:-$HOME/amanira-age-key.txt}"

for bin in docker age; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "ERROR: '$bin' belum terpasang." >&2
    exit 1
  fi
done
[[ -f "$AGE_IDENTITY_FILE" ]] || { echo "ERROR: private key age tidak ditemukan: $AGE_IDENTITY_FILE" >&2; exit 1; }

backup_file="${1:-}"
if [[ -z "$backup_file" ]]; then
  backup_file="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'amanira-*.dump.age' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n 1 | cut -d' ' -f2-)"
fi
[[ -n "$backup_file" && -f "$backup_file" ]] || { echo "ERROR: file backup tidak ditemukan." >&2; exit 1; }

container="amanira-restore-drill-$(date +%s)-$$"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --name "$container" \
  -e POSTGRES_USER=amanira \
  -e POSTGRES_PASSWORD=restore-drill-only \
  -e POSTGRES_DB=amanira_restore \
  postgres:16-alpine >/dev/null

ready=0
for _ in $(seq 1 30); do
  if docker exec "$container" pg_isready -U amanira -d amanira_restore >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then
  echo "ERROR: PostgreSQL sementara tidak siap." >&2
  exit 1
fi

age -d -i "$AGE_IDENTITY_FILE" "$backup_file" \
  | docker exec -i "$container" pg_restore -U amanira -d amanira_restore --no-owner --no-privileges --exit-on-error

check="$(docker exec "$container" psql -U amanira -d amanira_restore -At -c "SELECT CASE WHEN (SELECT count(*) FROM \"Mosques\") > 0 AND (SELECT count(*) FROM \"Users\" WHERE \"Role\" = 'Admin Sistem') > 0 THEN 'ok' ELSE 'fail' END;")"
if [[ "$check" != "ok" ]]; then
  echo "ERROR: hasil restore tidak memiliki data masjid/Admin Sistem." >&2
  exit 1
fi

summary="$(docker exec "$container" psql -U amanira -d amanira_restore -At -c "SELECT 'Categories=' || (SELECT count(*) FROM \"Categories\") || '; Mosques=' || (SELECT count(*) FROM \"Mosques\") || '; Users=' || (SELECT count(*) FROM \"Users\") || '; Transactions=' || (SELECT count(*) FROM \"Transactions\") || '; ReportPeriods=' || (SELECT count(*) FROM \"ReportPeriods\");")"
echo "Restore drill OK: $(basename "$backup_file")"
echo "  $summary"
