#!/usr/bin/env bash
# Backup harian volume media production (banner, galeri, QRIS) ke file terenkripsi (age).
# Media disimpan di volume Docker `amanira-prod-media`; DB backup TIDAK memuat file ini.
set -Eeuo pipefail
umask 077

BACKUP_ENV_FILE="${BACKUP_ENV_FILE:-/etc/amanira/backup.env}"
if [[ -f "$BACKUP_ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "$BACKUP_ENV_FILE"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-/var/backups/amanira}"
MEDIA_VOLUME="${MEDIA_VOLUME:-amanira-prod-media}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
AGE_RECIPIENT="${AGE_RECIPIENT:-}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"

for bin in docker age; do
  command -v "$bin" >/dev/null 2>&1 || { echo "ERROR: '$bin' belum terpasang." >&2; exit 1; }
done
: "${AGE_RECIPIENT:?Set AGE_RECIPIENT (public key age1...) di /etc/amanira/backup.env}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="$(mktemp "$BACKUP_DIR/.amanira-media-$stamp.XXXXXX")"
trap 'rm -f "$tmp"' EXIT

# Tar stream dari volume read-only, langsung dienkripsi age (tidak ada arsip plaintext di disk).
docker run --rm -v "${MEDIA_VOLUME}:/data:ro" busybox:1.36 \
  tar czf - -C /data . | age -r "$AGE_RECIPIENT" -o "$tmp"

file="$BACKUP_DIR/amanira-media-$stamp.tar.gz.age"
mv "$tmp" "$file"
chmod 600 "$file"
[[ -s "$file" ]] || { echo "ERROR: file backup media kosong." >&2; exit 1; }

if [[ -n "$RCLONE_REMOTE" ]]; then
  command -v rclone >/dev/null 2>&1 || { echo "ERROR: rclone belum terpasang untuk RCLONE_REMOTE." >&2; exit 1; }
  remote_file="${RCLONE_REMOTE%/}/$(basename "$file")"
  rclone copyto "$file" "$remote_file"
  rclone lsjson "$remote_file" >/dev/null
  rclone delete --min-age "${RETENTION_DAYS}d" --include 'amanira-media-*.tar.gz.age' "$RCLONE_REMOTE"
fi

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'amanira-media-*.tar.gz.age' -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -u +%FT%TZ)] Media backup OK: $(basename "$file") ($(du -h "$file" | cut -f1)) -> ${RCLONE_REMOTE:-lokal}"
