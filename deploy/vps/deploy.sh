#!/usr/bin/env bash
# Deploy / update AMANIRA di VPS (jalankan sebagai root atau user yang bisa docker).
# Pemakaian: sudo bash /opt/amanira/deploy/vps/deploy.sh
set -Eeuo pipefail
APP_DIR="${APP_DIR:-/opt/amanira}"
cd "$APP_DIR"
git pull --ff-only
if [[ ! -f .env ]]; then
  echo "ERROR: $APP_DIR/.env belum ada. Salin .env.example dan isi dulu." >&2
  exit 1
fi
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
curl -fsS https://amanira.id/api/health && echo
