#!/usr/bin/env bash
# Backup harian PostgreSQL production ke file terenkripsi (age) lalu salin ke object storage (rclone: R2 / B2 / S3).
# Jadwalkan lewat cron/systemd timer di VPS. Lihat README bagian "Backup & Restore".
set -Eeuo pipefail
umask 077

BACKUP_ENV_FILE="${BACKUP_ENV_FILE:-/etc/amanira/backup.env}"
if [[ -f "$BACKUP_ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "$BACKUP_ENV_FILE"
  set +a
fi

APP_DIR="${APP_DIR:-/opt/amanira}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_DIR/docker-compose.prod.yml}"
APP_ENV_FILE="${APP_ENV_FILE:-$APP_DIR/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amanira}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
AGE_RECIPIENT="${AGE_RECIPIENT:-}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"

for bin in docker age; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "ERROR: '$bin' belum terpasang." >&2
    exit 1
  fi
done
: "${AGE_RECIPIENT:?Set AGE_RECIPIENT (public key age1...) di /etc/amanira/backup.env}"

if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || (( RETENTION_DAYS < 7 )); then
  echo "ERROR: BACKUP_RETENTION_DAYS harus angka >= 7." >&2
  exit 1
fi
[[ -f "$COMPOSE_FILE" ]] || { echo "ERROR: compose file tidak ditemukan: $COMPOSE_FILE" >&2; exit 1; }
[[ -f "$APP_ENV_FILE" ]] || { echo "ERROR: file .env tidak ditemukan: $APP_ENV_FILE" >&2; exit 1; }

set -a
# shellcheck disable=SC1090
. "$APP_ENV_FILE"
set +a
POSTGRES_USER="${POSTGRES_USER:-amanira}"
POSTGRES_DB="${POSTGRES_DB:-amanira}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="$(mktemp "$BACKUP_DIR/.amanira-$stamp.XXXXXX")"
trap 'rm -f "$tmp"' EXIT

# pg_dump format custom (sudah terkompresi) dialirkan langsung ke age; tidak ada dump plaintext di disk.
docker compose --env-file "$APP_ENV_FILE" -f "$COMPOSE_FILE" exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges \
  | age -r "$AGE_RECIPIENT" -o "$tmp"

file="$BACKUP_DIR/amanira-$stamp.dump.age"
mv "$tmp" "$file"
chmod 600 "$file"
[[ -s "$file" ]] || { echo "ERROR: file backup kosong." >&2; exit 1; }

if [[ -n "$RCLONE_REMOTE" ]]; then
  if ! command -v rclone >/dev/null 2>&1; then
    echo "ERROR: rclone belum terpasang untuk RCLONE_REMOTE." >&2
    exit 1
  fi
  remote_file="${RCLONE_REMOTE%/}/$(basename "$file")"
  rclone copyto "$file" "$remote_file"
  # Pastikan file benar-benar ada di remote sebelum backup lama dipangkas.
  rclone lsjson "$remote_file" >/dev/null
  rclone delete --min-age "${RETENTION_DAYS}d" --include 'amanira-*.dump.age' "$RCLONE_REMOTE"
fi

# Retensi lokal (hanya file dengan prefix amanira- di folder backup khusus).
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'amanira-*.dump.age' -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -u +%FT%TZ)] Backup OK: $(basename "$file") ($(du -h "$file" | cut -f1)) -> ${RCLONE_REMOTE:-lokal}"
