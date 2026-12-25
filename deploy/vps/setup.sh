#!/usr/bin/env bash
# Persiapan awal VPS Ubuntu 24.04 untuk AMANIRA (jalankan sebagai root).
# Idempoten: aman dijalankan ulang.
#   curl -fsSL https://raw.githubusercontent.com/bagusseptiady/amanira/main/deploy/vps/setup.sh | bash
# atau setelah clone:
#   sudo bash deploy/vps/setup.sh
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: jalankan sebagai root (sudo bash $0)." >&2
  exit 1
fi

log() { echo "[setup] $*"; }

# --- 1. Swap 2 GB (wajib nyaman untuk VPS 2 GB; build image .NET + Node juga lebih aman) ---
if ! swapon --show=NAME --noheadings | grep -qx '/swapfile'; then
  log "Membuat /swapfile 2 GB..."
  if ! fallocate -l 2G /swapfile 2>/dev/null; then
    dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
  fi
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
sysctl -w vm.swappiness=20 >/dev/null
grep -q '^vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=20' >> /etc/sysctl.conf

# --- 2. Update & paket dasar ---
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get install -y --no-install-recommends \
  ca-certificates curl git ufw fail2ban unattended-upgrades age rclone jq

# --- 3. Firewall: hanya SSH, HTTP, HTTPS ---
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# --- 4. Fail2ban + update keamanan otomatis ---
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null 2>&1 || true

# --- 5. Docker Engine + Compose plugin (repo resmi Docker, bukan snap) ---
if ! command -v docker >/dev/null 2>&1; then
  log "Memasang Docker Engine..."
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

log "Selesai. Swap: $(swapon --show --noheadings | awk '$1=="/swapfile"{print $3}')"
log "Docker: $(docker --version)"
log "Lanjutkan clone repo ke /opt/amanira dan isi .env (lihat README bagian Deploy ke VPS)."
