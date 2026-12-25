# Deploy Demo Gratis: Cloudflare Pages + Render + Neon

> **Catatan (2026):** Render kini meminta verifikasi kartu pembayaran (otorisasi sementara $1, plan tetap Free) sebelum deploy. Untuk jalur **tanpa kartu** yang persisten, gunakan panduan [`cloudflare-pages-monsterasp.md`](cloudflare-pages-monsterasp.md) (Cloudflare Pages + MonsterASP.NET + PostgreSQL MonsterASP). Panduan Back4app lama (`cloudflare-pages-back4app.md`) tidak disarankan karena URL container Free kedaluwarsa setelah ±60 menit. Panduan Render di bawah tetap bisa dipakai bila Anda bersedia verifikasi kartu.

Panduan ini men-deploy AMANIRA sebagai **demo online gratis** memakai domain bawaan Cloudflare (`https://<project>.pages.dev`) tanpa membeli domain atau VPS.

> **Ini bukan deployment produksi penuh.** Cloudflare Pages hanya melayani frontend statis; backend ASP.NET Core berjalan di Render (free) dan database di Neon (free). Konsekuensinya: tidak ada subdomain `<slug>.amanira.id`, API tidur saat tidak dipakai, upload media hilang saat redeploy, dan halaman landing/langganan pusat (`CentralLandingPage`) tidak tampil — yang tampil adalah portal multi-masjid gaya lokal dengan pemilih masjid. Untuk produksi berbayar dengan subdomain, lihat bagian **Deploy ke VPS (Production)** di README.

## Arsitektur

```text
Browser
  │  https://<project>.pages.dev
  ▼
Cloudflare Pages (frontend React/Vite)
  │  /api/*  →  frontend/functions/api/[[path]].js  (Pages Function, proxy same-origin)
  ▼
Render Web Service (Docker, ASP.NET Core 9)  ──►  Neon PostgreSQL (free)
  │
  └─ media upload sementara di disk Render (hilang saat restart/redeploy)
```

- Frontend tetap memanggil `/api` (tidak perlu ubah kode atau CORS).
- `Tenant__Enforce=false` di demo membuat API menerima host `pages.dev`/`onrender.com` dan mengembalikan semua masjid, termasuk tenant demo baca-saja **Masjid Al-Amanah** yang sudah berisi data & konten contoh.
- Semua pengaturan backend ada di `render.yaml` di root repo, termasuk `Media__RootPath=/data/media` (folder sudah disiapkan di Dockerfile untuk user non-root `app`; tanpa volume persisten isinya sementara).

## Prasyarat

- Akun **GitHub** (repo sebaiknya private).
- Akun **Cloudflare** (gratis).
- Akun **Render** (gratis, bisa daftar dengan GitHub).
- Akun **Neon** (gratis, https://neon.tech).
- Repo sudah di-push ke GitHub. Repo lokal sudah diinisialisasi di branch `main`; buat repo **kosong** (private, tanpa README/.gitignore) di GitHub, lalu dari root proyek:

  ```powershell
  git remote add origin https://github.com/<user>/<repo>.git
  git push -u origin main
  ```

## 1. Buat database di Neon (gratis)

1. Buka https://console.neon.tech → **Create project**.
2. Pilih region terdekat (mis. **Singapore** / `ap-southeast-1`), nama database mis. `amanira`.
3. Salin **connection string** dari dashboard Neon (bentuknya `postgresql://user:pass@host/db?sslmode=require`).
4. Ubah menjadi format Npgsql (key-value) untuk `ConnectionStrings__Default`:

   ```text
   Host=<host-neon>;Port=5432;Database=<nama-db>;Username=<user>;Password=<password>;SSL Mode=Require;Trust Server Certificate=true
   ```

   Contoh:

   ```text
   Host=ep-cool-name.ap-southeast-1.aws.neon.tech;Port=5432;Database=amanira;Username=neondb_owner;Password=xxxxxxxx;SSL Mode=Require;Trust Server Certificate=true
   ```

   > Npgsql tidak menerima format `postgresql://...`; gunakan format di atas. Jangan menaruh connection string di repo.

## 2. Deploy backend ke Render (Blueprint)

1. Buka https://dashboard.render.com → **New** → **Blueprint**.
2. Pilih repo GitHub Anda. Render membaca `render.yaml` di root repo.
3. Render akan membuat satu web service **`amanira-api`** (Docker, plan Free, region Singapore, health check `/api/health`).
4. Saat diminta, isi tiga environment variable bertanda `sync: false`:

   | Variable | Isi |
   | --- | --- |
   | `ConnectionStrings__Default` | Connection string Neon dari langkah 1 |
   | `Jwt__Key` | String acak minimal 32 karakter (disarankan 64 hex) |
   | `Seed__Admin__Password` | Password Admin Sistem, minimal 12 karakter (simpan di password manager) |

   Contoh membuat `Jwt__Key` 64 hex di PowerShell (kompatibel Windows PowerShell 5.1 & PowerShell 7):

   ```powershell
   $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
   $b = New-Object byte[] 32
   $rng.GetBytes($b)
   $rng.Dispose()
   ([BitConverter]::ToString($b) -replace '-', '').ToLower()
   ```

5. Klik **Apply / Deploy**. Tunggu log build dan start selesai. Startup pertama otomatis menjalankan migrasi database, membuat tenant demo, paket langganan, Admin Sistem (`admin@amanira.id` dengan password yang Anda isi), dan satu masjid awal **Masjid Al-Ikhlas** (uji coba 14 hari).
6. Cek:

   ```text
   https://<nama-service>.onrender.com/api/health
   ```

   Harus membalas `{"status":"ok",...}`. Nama service bisa mendapat suffix acak jika `amanira-api` sudah dipakai akun lain — salin URL aktual dari dashboard Render.

> Jika memilih setup manual (tanpa Blueprint): buat **New → Web Service**, root repo, runtime **Docker**, Dockerfile Path `backend/Amanira.Api/Dockerfile`, Docker Context `backend/Amanira.Api`, health check `/api/health`, lalu isi semua environment variable seperti di `render.yaml`.

## 3. Deploy frontend ke Cloudflare Pages

1. Buka https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pilih repo yang sama.
3. Isi konfigurasi build:

   | Pengaturan | Nilai |
   | --- | --- |
   | Framework preset | None (atau Vite) |
   | Root directory | `frontend` |
   | Build command | `npm ci && npm run build` |
   | Build output directory | `dist` |

4. Tambahkan **Environment variable** untuk Production (dan Preview bila mau):

   | Variable | Nilai |
   | --- | --- |
   | `API_ORIGIN` | `https://<nama-service>.onrender.com` (tanpa garis miring akhir) |

5. Klik **Save and Deploy**. Cloudflare otomatis men-deploy Pages Function dari `frontend/functions/api/[[path]].js`, `_redirects` (SPA fallback), dan `_headers` (header keamanan dasar).
6. Setelah selesai, buka URL bawaan Cloudflare, mis. **`https://amanira.pages.dev/`**.

> Jika nama project `amanira` sudah dipakai, Cloudflare memberi nama lain (mis. `amanira-xxxx.pages.dev`). Tidak masalah; `API_ORIGIN` tetap ke URL Render.

## 4. Verifikasi

1. **Portal publik** — buka `https://<project>.pages.dev/`. Karena API mengembalikan tenant demo lebih dulu, halaman awal menampilkan **Masjid Al-Amanah** dengan banner, galeri, QRIS contoh, laporan, dan label **Data Ilustratif**. Gunakan pemilih masjid untuk melihat **Masjid Al-Ikhlas** (masih kosong).
2. **Login Admin Sistem** — buka `https://<project>.pages.dev/pengurus/login`, masuk dengan `admin@amanira.id` dan `Seed__Admin__Password` yang Anda buat. Dari sini Admin dapat mengunggah konten untuk Masjid Al-Ikhlas, memantau order langganan, dan memperpanjang uji coba 14 hari lewat **Kelola Masjid**.
3. **Masuk demo (baca-saja)**:
   - Bendahara: `https://<project>.pages.dev/pengurus/demo-login?role=bendahara`
   - Ketua: `https://<project>.pages.dev/pengurus/demo-login?role=ketua`
4. **Cek proxy API** — `https://<project>.pages.dev/api/health` harus mengembalikan `status: ok`.

## 5. Menjaga API tetap bangun (opsional)

Render free menidurkan web service setelah ±15 menit tanpa permintaan; permintaan pertama setelah tidur bisa lambat 30–60 detik dan kadang melewati batas waktu proxy.

- Buat monitor HTTP gratis (mis. UptimeRobot) ke `https://<nama-service>.onrender.com/api/health` setiap **5 menit**.
- Satu service yang bangun 24/7 memakai ±730–744 jam/bulan; batas Render free adalah 750 jam/bulan per akun. Jangan menjalankan lebih dari satu service free 24/7.
- Alternatif: cron Worker Cloudflare yang memanggil `/api/health` setiap 10 menit.

## Batasan & keamanan demo gratis

- **Tanpa subdomain per masjid.** `pages.dev` tidak mendukung wildcard subdomain; frontend berjalan dalam mode lokal (`/?mosque=<slug>`) dengan pemilih masjid.
- **Halaman landing/langganan pusat tidak tampil** di `pages.dev`; yang tampil adalah portal publik gaya lokal. Formulir order langganan tetap bisa diakses lewat API, tetapi bukan lewat landing pusat.
- **Media upload sementara.** Disk Render free bersifat ephemeral: gambar yang diunggah hilang saat service restart/redeploy. Untuk demo, gunakan gambar bawaan (`/images/hero-mosque.jpg`, `/images/sample-qris.png`) atau terima bahwa upload bersifat sementara.
- **API bisa tidur** (lihat langkah 5).
- **Uji coba 14 hari.** Masjid awal mendapat trial 14 hari; setelah itu panel pengurusnya terkunci hingga Admin Sistem memperpanjang lewat **Kelola Masjid**. Portal publik tetap online.
- **`Tenant__Enforce=false` hanya untuk demo.** Jangan gunakan konfigurasi ini untuk data keuangan nyata atau multi-tenant publik. Jangan pernah memakai akun/kata sandi Development (`Amanira2026!`) di deployment publik.
- **Jangan taruh rahasia di repo.** `ConnectionStrings__Default`, `Jwt__Key`, dan `Seed__Admin__Password` hanya di dashboard Render. Setelah deploy pertama berhasil, env `Seed__*` boleh dihapus dari Render karena seeding awal sudah idempoten.
- **Database Neon free** memiliki batas penyimpanan dan compute; tidak untuk backup produksi.

## Pindah ke domain + VPS nanti

Saat sudah siap berbayar:

1. Beli domain (mis. `amanira.id`) dan VPS, ikuti **Deploy ke VPS (Production)** di README (`docker-compose.prod.yml`, Caddy, `Tenant__Enforce=true`, volume media persisten, backup terenkripsi).
2. Arahkan DNS domain ke Cloudflare, lalu ke IP VPS (record `A @` dan `A *`).
3. Jika data demo di Neon ingin dibawa: `pg_dump` dari Neon lalu restore ke PostgreSQL VPS sebelum `api` dijalankan, atau mulai dari database kosong dengan seed production.
4. Hapus project Pages/Render demo atau biarkan sebagai staging terpisah dengan database sendiri.

## Uji lokal (opsional)

Proxy Pages Function bisa diuji tanpa akun Cloudflare:

```powershell
# dari root repo, dengan API lokal di http://localhost:5100
node C:\path\ke\test-pages-function.mjs
```

Atau dengan Wrangler (jika terpasang):

```powershell
cd frontend
npm run build
npx wrangler pages dev dist --binding API_ORIGIN=http://localhost:5100
```
