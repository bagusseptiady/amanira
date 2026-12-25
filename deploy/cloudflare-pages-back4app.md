# Deploy Demo Gratis (Lama/Referensi): Cloudflare Pages + Back4app Containers + Neon

> **Tidak disarankan untuk demo yang harus selalu online (2026).** Back4app Containers paket Free memberi URL sementara berbentuk `https://<app>-<acak>.back4.app` yang **kedaluwarsa setelah ±60 menit**; deployment ulang menghasilkan URL baru. URL permanen/custom domain dan auto-deploy saat push memerlukan paket berbayar. Karena `API_ORIGIN` di Cloudflare Pages harus diubah setiap kali URL berubah, jalur ini tidak cocok untuk demo publik yang dibagikan. **Gunakan panduan [`cloudflare-pages-monsterasp.md`](cloudflare-pages-monsterasp.md)** (Cloudflare Pages + MonsterASP.NET + PostgreSQL MonsterASP) yang memberi subdomain permanen `*.runasp.net` tanpa kartu. Panduan Back4app di bawah dipertahankan sebagai referensi/latar belakang.

Panduan ini men-deploy AMANIRA sebagai **demo online gratis** memakai domain bawaan Cloudflare (`https://<project>.pages.dev`) **tanpa kartu kredit/debit dan tanpa VPS**. Backend ASP.NET Core dijalankan di **Back4app Containers** (Free: 0,25 CPU, 256 MB RAM, 100 GB transfer, region USA, Docker dari GitHub) dan database di **Neon PostgreSQL** (Free).

> **Ini bukan deployment produksi penuh.** Cloudflare Pages hanya melayani frontend statis; backend berjalan di Back4app dan database di Neon. Konsekuensinya: tidak ada subdomain `<slug>.amanira.id`, upload media hilang saat restart/redeploy, dan halaman landing/langganan pusat (`CentralLandingPage`) tidak tampil — yang tampil adalah portal multi-masjid gaya lokal dengan pemilih masjid. Untuk produksi berbayar dengan subdomain, lihat bagian **Deploy ke VPS (Production)** di README.

## Arsitektur

```text
Browser
  │  https://<project>.pages.dev
  ▼
Cloudflare Pages (frontend React/Vite)
  │  /api/*  →  frontend/functions/api/[[path]].js  (Pages Function, proxy same-origin)
  ▼
Back4app Containers (Docker, ASP.NET Core 9, free, region USA)  ──►  Neon PostgreSQL (free)
  │
  └─ media upload sementara di disk container (hilang saat restart/redeploy)
```

- Frontend tetap memanggil `/api` (tidak perlu ubah kode atau CORS).
- `TENANT__ENFORCE=false` di demo membuat API menerima host `pages.dev`/`back4.app` dan mengembalikan semua masjid, termasuk tenant demo baca-saja **Masjid Al-Amanah** yang sudah berisi data & konten contoh.
- Variabel environment di Back4app **hanya boleh huruf besar, angka, dan underscore**, jadi nama konfigurasi .NET ditulis kapital dengan `__` (mis. `CONNECTIONSTRINGS__DEFAULT`). .NET tetap membacanya sebagai `ConnectionStrings:Default` (tidak peka huruf besar/kecil).
- Port `8080` sudah di-`EXPOSE` di `backend/Amanira.Api/Dockerfile` dan Back4app merutekan ke port yang di-expose tersebut.

## Prasyarat

- Akun **GitHub** (repo `bagusseptiady/amanira`).
- Akun **Cloudflare** (gratis).
- Akun **Back4app** (gratis, tanpa kartu; daftar dengan GitHub/Google/email di https://www.back4app.com/).
- Akun **Neon** (gratis, https://neon.tech).
- Perubahan repo sudah di-push ke branch `main`.

## 1. Siapkan database di Neon (gratis)

Back4app free berjalan di **region USA**. Agar latensi rendah dan startup pertama cepat:

- **Disarankan** buat project Neon **baru** (database `amanira`) dengan region **AWS US East (Ohio/N. Virginia)** — project Neon lama (`ap-southeast-1`) tetap bisa dipakai, tetapi backend USA → database Singapura membuat setiap query lambat (±200 ms per query) dan seeding awal bisa memakan puluhan detik.
- Salin connection string dari dashboard Neon, lalu ubah ke format Npgsql (key-value) untuk `CONNECTIONSTRINGS__DEFAULT`:

  ```text
  Host=<host-neon>;Port=5432;Database=amanira;Username=<user>;Password=<password>;SSL Mode=Require;Trust Server Certificate=true
  ```

  > Jangan menaruh connection string di repo/chat. Tempel langsung di Environment Variables Back4app. Npgsql tidak menerima format `postgresql://...`.

## 2. Deploy backend ke Back4app Containers

1. Buka https://containers.back4app.com/ (atau dashboard Back4app → menu **Containers**) → **Create New App** / **New App**.
2. **Import GitHub Repo** → izinkan GitHub App **Back4App Containers** mengakses repo `bagusseptiady/amanira` (bisa pilih *Only select repositories* → `amanira`).
3. Pilih repo, lalu isi konfigurasi deploy:

   | Pengaturan | Nilai |
   | --- | --- |
   | App Name | `amanira-api` (atau nama lain yang tersedia) |
   | Branch | `main` |
   | Root | `backend/Amanira.Api` |
   | Auto Deployment | hanya tersedia di paket berbayar; di Free, deploy ulang manual dari dashboard setelah push |

4. Tambahkan **Environment Variables** berikut (nama wajib persis huruf besar semua):

   **Rahasia (jangan dibagikan/di-commit):**

   | Variable | Nilai |
   | --- | --- |
   | `CONNECTIONSTRINGS__DEFAULT` | Connection string Npgsql Neon dari langkah 1 |
   | `JWT__KEY` | String acak minimal 32 karakter (disarankan 64 hex, lihat perintah di bawah) |
   | `SEED__ADMIN__PASSWORD` | Password Admin Sistem pilihan Anda, minimal 12 karakter (simpan di password manager) |

   **Non-rahasia (wajib untuk Production):**

   | Variable | Nilai |
   | --- | --- |
   | `ASPNETCORE_ENVIRONMENT` | `Production` |
   | `TENANT__ENFORCE` | `false` |
   | `TENANT__ROOTDOMAIN` | `amanira.id` |
   | `MEDIA__ROOTPATH` | `/data/media` |
   | `JWT__ISSUER` | `Amanira.Api` |
   | `JWT__AUDIENCE` | `Amanira.Web` |
   | `JWT__EXPIRESMINUTES` | `480` |
   | `SUBSCRIPTION__GRACEDAYS` | `7` |
   | `SUBSCRIPTION__DEMOMOSQUESLUG` | `demo` |
   | `SUBSCRIPTION__BANKNAME` | `BCA` |
   | `SUBSCRIPTION__BANKACCOUNTNUMBER` | `7115271211` |
   | `SUBSCRIPTION__BANKACCOUNTHOLDER` | `BAGUS SEPTIADY` |
   | `SUBSCRIPTION__CONTACTEMAIL` | `baguseptiady@gmail.com` |
   | `SUBSCRIPTION__CONTACTWHATSAPP` | `6285887081075` |
   | `SEED__ADMIN__NAME` | `Admin AMANIRA` |
   | `SEED__ADMIN__EMAIL` | `admin@amanira.id` |
   | `SEED__MOSQUE__NAME` | `Masjid Al-Ikhlas` |
   | `SEED__MOSQUE__AREA` | `Tebet, Jakarta Selatan` |
   | `SEED__MOSQUE__ADDRESS` | `Jl. Contoh No. 1, Tebet, Jakarta Selatan` |
   | `SEED__MOSQUE__OPENINGBALANCE` | `0` |

   > Jangan mengisi `SEED__DEMODATA=true` di Production — backend sengaja menolaknya. Data demo publik (`demo`, Masjid Al-Amanah) tetap dibuat otomatis oleh seeding production tanpa akun berpassword diketahui.

   Contoh membuat `JWT__KEY` 64 hex di PowerShell (kompatibel Windows PowerShell 5.1 & PowerShell 7):

   ```powershell
   $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
   $b = New-Object byte[] 32
   $rng.GetBytes($b)
   $rng.Dispose()
   ([BitConverter]::ToString($b) -replace '-', '').ToLower()
   ```

5. Klik **Create App** / **Deploy**. Pada build pertama Back4app akan:
   - membangun image dari `backend/Amanira.Api/Dockerfile` (.NET 9 SDK → Runtime);
   - menjalankan container dengan `ASPNETCORE_URLS=http://+:8080` (sudah di-bake di Dockerfile);
   - menjalankan migrasi EF Core dan seeding production: 8 kategori, paket langganan, tenant demo baca-saja **Masjid Al-Amanah**, satu Admin Sistem (`admin@amanira.id` + `SEED__ADMIN__PASSWORD`), dan satu masjid awal **Masjid Al-Ikhlas** (uji coba 14 hari).
6. Tunggu status deploy **Ready/Available** dan log menampilkan `Now listening on: http://[::]:8080` serta seeding selesai.
7. Buka URL aplikasi dari dashboard Back4app. Pada paket Free, bentuk URL-nya sementara: `https://<app>-<acak>.back4.app` (bukan `*.b4a.run`), dan **URL kedaluwarsa setelah ±60 menit** (dashboard menandai `URL Expired`, request berikutnya mengembalikan 404). Deploy ulang menghasilkan URL baru yang juga sementara. Untuk sementara selama URL masih aktif, cek:

   ```text
   https://<app>-<acak>.back4.app/api/health
   ```

   Harus membalas `{"status":"ok",...}`. Untuk URL permanen dan auto-deploy, Back4app memerlukan paket berbayar; karena itu gunakan panduan MonsterASP untuk demo yang persisten.

> Jika build/deploy gagal, buka log build & running di dashboard Back4app. Penyebab umum: nama environment variable salah/tidak kapital, `Root` bukan `backend/Amanira.Api`, atau database Neon belum bisa diakses.

## 3. Deploy frontend ke Cloudflare Pages

1. Buka https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pilih repo `bagusseptiady/amanira`, branch produksi `main`.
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
   | `API_ORIGIN` | `https://<app>-<acak>.back4.app` (tanpa garis miring akhir; pada Free URL ini kedaluwarsa ±60 menit) |

5. Klik **Save and Deploy**. Cloudflare otomatis men-deploy Pages Function `frontend/functions/api/[[path]].js`, `_redirects` (SPA fallback), dan `_headers` (header keamanan dasar).
6. Setelah selesai, buka URL bawaan Cloudflare, mis. **`https://amanira.pages.dev/`** (jika nama `amanira` sudah dipakai, Cloudflare memberi nama lain seperti `amanira-xxxx.pages.dev`).

> **URL Back4app free kedaluwarsa.** Setelah ±60 menit, URL `https://<app>-<acak>.back4.app` mati (404). Back4app free tidak menyediakan URL permanen; setiap redeploy membuat URL baru. Jadi Anda harus memperbarui `API_ORIGIN` di Cloudflare Pages lalu **Retry deployment** setiap kali URL berubah — tidak praktis untuk demo yang dibagikan. Ini alasan utama beralih ke MonsterASP (`https://<site>.runasp.net`).

## 4. Verifikasi

1. **Portal publik** — buka `https://<project>.pages.dev/`. Tampilan awal adalah **Masjid Al-Amanah** (tenant demo) dengan banner, galeri, QRIS contoh, laporan, dan label **Data Ilustratif**. Gunakan pemilih masjid untuk melihat **Masjid Al-Ikhlas** (masih kosong).
2. **Login Admin Sistem** — buka `https://<project>.pages.dev/pengurus/login`, masuk dengan `admin@amanira.id` dan `SEED__ADMIN__PASSWORD` yang Anda buat. Dari sini Admin dapat mengunggah konten untuk Masjid Al-Ikhlas, memantau order langganan, dan memperpanjang uji coba 14 hari lewat **Kelola Masjid**.
3. **Masuk demo (baca-saja)**:
   - Bendahara: `https://<project>.pages.dev/pengurus/demo-login?role=bendahara`
   - Ketua: `https://<project>.pages.dev/pengurus/demo-login?role=ketua`
4. **Cek proxy API** — `https://<project>.pages.dev/api/health` harus mengembalikan `status: ok`.
5. **Uji tulis ditolak untuk demo** — akun demo hanya baca-saja; aksi simpan/ubah dari sesi demo harus ditolak API.

## Batasan & keamanan demo gratis

- **Tanpa subdomain per masjid.** `pages.dev` tidak mendukung wildcard subdomain; frontend berjalan dalam mode lokal (`/?mosque=<slug>`) dengan pemilih masjid.
- **Halaman landing/langganan pusat tidak tampil** di `pages.dev`; yang tampil adalah portal publik gaya lokal.
- **Resource Back4app Free**: 0,25 CPU, 256 MB RAM, 100 GB transfer, region USA. Tidak ada penagihan kartu; jika butuh resource lebih, paket Shared berbayar ($5/bulan) atau pindah ke VPS.
- **URL sementara 60 menit.** Paket Free memberi URL `https://<app>-<acak>.back4.app` yang kedaluwarsa setelah ±60 menit dan berganti saat redeploy; URL permanen/custom domain dan auto-deploy butuh paket berbayar. Untuk demo persisten tanpa kartu, gunakan [`cloudflare-pages-monsterasp.md`](cloudflare-pages-monsterasp.md).
- **Media upload sementara.** Disk container bersifat ephemeral: gambar yang diunggah hilang saat container restart/redeploy. Untuk demo, gunakan gambar bawaan (`/images/hero-mosque.jpg`, `/images/sample-qris.png`) atau terima bahwa upload bersifat sementara.
- **Uji coba 14 hari.** Masjid awal mendapat trial 14 hari; setelah itu panel pengurusnya terkunci hingga Admin Sistem memperpanjang lewat **Kelola Masjid**. Portal publik tetap online.
- **`TENANT__ENFORCE=false` hanya untuk demo.** Jangan gunakan konfigurasi ini untuk data keuangan nyata atau multi-tenant publik. Jangan pernah memakai akun/kata sandi Development (`Amanira2026!`) di deployment publik.
- **Rahasia hanya di dashboard Back4app**, bukan di repo. Setelah deploy pertama berhasil, variabel `SEED__*` boleh dihapus dari Back4app karena seeding awal sudah idempoten (tetap siapkan cadangan password Admin Sistem). Jika connection string Neon pernah dibagikan di chat, **rotasi password Neon** lalu perbarui `CONNECTIONSTRINGS__DEFAULT`.
- **Database Neon free** memiliki batas penyimpanan dan compute (compute idle otomatis); tidak untuk backup produksi. Akses pertama setelah idle bisa lebih lambat karena Neon menyala kembali.

## Pindah ke domain + VPS nanti

1. Beli domain (mis. `amanira.id`) dan VPS, ikuti **Deploy ke VPS (Production)** di README (`docker-compose.prod.yml`, Caddy, `Tenant__Enforce=true`, volume media persisten, backup terenkripsi).
2. Arahkan DNS domain ke Cloudflare, lalu ke IP VPS (record `A @` dan `A *`).
3. Jika data demo di Neon ingin dibawa: `pg_dump` dari Neon lalu restore ke PostgreSQL VPS sebelum `api` dijalankan, atau mulai dari database kosong dengan seed production.
4. Hapus app Back4app/Pages demo atau biarkan sebagai staging terpisah dengan database sendiri.

## Uji lokal (opsional)

Proxy Pages Function bisa diuji tanpa akun Cloudflare dengan API lokal di `http://localhost:5100`:

```powershell
# dari root repo
node C:\path\ke\test-pages-function.mjs
```

Atau dengan Wrangler (jika terpasang):

```powershell
cd frontend
npm run build
npx wrangler pages dev dist --binding API_ORIGIN=http://localhost:5100
```
