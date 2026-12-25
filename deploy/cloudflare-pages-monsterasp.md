# Deploy Demo Gratis: Cloudflare Pages + MonsterASP.NET + PostgreSQL

Panduan ini men-deploy AMANIRA sebagai **demo online gratis tanpa kartu kredit/debit dan tanpa VPS**, memakai domain bawaan Cloudflare (`https://<project>.pages.dev`) dan **MonsterASP.NET** free plan (Windows/IIS, subdomain permanen `*.runasp.net`).

> **Bukan deployment produksi penuh.** Cloudflare Pages hanya melayani frontend statis; backend ASP.NET Core berjalan di MonsterASP dan database di PostgreSQL MonsterASP. Konsekuensinya: tidak ada subdomain `<slug>.amanira.id`, halaman landing/langganan pusat (`CentralLandingPage`) tidak tampil, resource terbatas, tidak ada backup harian, dan paket Free tidak otomatis deploy saat push. Untuk produksi berbayar dengan subdomain dan volume persisten, lihat bagian **Deploy ke VPS (Production)** di README.

Contoh deployment yang sedang berjalan (Desember 2026):

| Komponen | URL / Lokasi |
| --- | --- |
| Frontend | `https://amanira.pages.dev` (Cloudflare Pages, branch `main`) |
| Proxy API | `https://amanira.pages.dev/api/*` → Pages Function `frontend/functions/api/[[path]].js` |
| Backend | `https://amanira.runasp.net` (MonsterASP free, .NET 9; **HTTPS masih menunggu tiket dukungan** — sementara `API_ORIGIN` memakai `http://amanira.runasp.net`) |
| Database | PostgreSQL MonsterASP `db90499` (`db90499.databaseasp.net`, PgBouncer, schema dibuat otomatis saat startup) |
| Media | `App_Data\media` di situs MonsterASP (bertahan saat rebuild/publish; tanpa backup otomatis) |

## Arsitektur

```text
Browser (HTTPS)
  │  https://<project>.pages.dev
  ▼
Cloudflare Pages (frontend React/Vite)
  │  /api/*  →  frontend/functions/api/[[path]].js  (Pages Function, proxy same-origin)
  ▼
MonsterASP.NET free (Windows/IIS, ASP.NET Core 9)  ──►  PostgreSQL MonsterASP (free, PgBouncer)
  │
  └─ upload media di App_Data\media (tanpa backup di paket Free)
```

- Frontend tetap memanggil `/api` (tanpa CORS); Pages Function meneruskan request ke `API_ORIGIN` dan mempertahankan status/header/body.
- `TENANT__ENFORCE=false` membuat API menerima host `pages.dev` / `runasp.net` dan mengembalikan semua masjid, termasuk tenant demo baca-saja **Masjid Al-Amanah** beserta data contoh.
- MonsterASP mempublikasikan hasil `dotnet publish` ke `/wwwroot`; **Application Pool** membaca environment variable dengan format `__` untuk nested key.
- **Mengapa bukan Back4app free?** URL container Back4app free (`https://<app>-<acak>.back4.app`) kedaluwarsa setelah ±60 menit dan deployment ulang menghasilkan URL baru; URL permanen serta auto-deploy perlu paket berbayar. MonsterASP free memberi subdomain permanen `<site>.runasp.net` dan database persisten, walau deploy dan HTTPS-nya manual.

## Prasyarat

- Repo GitHub `bagusseptiady/amanira` sudah di-push ke branch `main` (repo boleh publik; tidak ada secrets di dalamnya).
- Akun **Cloudflare** gratis.
- Akun **MonsterASP.NET** gratis (daftar di https://admin.monsterasp.net/login).
- Tidak perlu kartu kredit/debit.

## 1. Buat website di MonsterASP

1. Login ke https://admin.monsterasp.net → **Websites / Create new website**.
2. Buat website baru dengan nama `amanira` (atau nama lain yang tersedia), sehingga mendapat alamat **`https://<site>.runasp.net`** (contoh: `amanira.runasp.net`).
3. Pilih tipe **My own application / .NET** dan paket **Free** (region EU/Germany, 256 MB RAM, 5 GB disk). Pastikan status website **Enabled**.
4. Catat **site ID** dan **GUID** dari halaman overview (`/app/site/site/info?guid=...`); GUID dipakai di URL menu admin.
5. Buka **Scripting → ASP.NET / .NET**:
   - **ASP.NET Version**: `.NET 10.x/9.x/8.x/7.x/6.x/5.x/Core` (mendukung target `net9.0`).
   - **ASP.NET Mode**: `Integrated (recommended)`.
   - **Bitness**: `32-bit (x86, default)` atau `64-bit (x64)` — keduanya berjalan; setiap pengaturan disimpan terpisah dan dapat me-recycle application pool.

## 2. Buat database PostgreSQL di MonsterASP

1. Di dashboard MonsterASP buka **Databases → PostgreSQL → Create database** (paket Free).
2. Catat detail koneksi dari halaman overview database:
   - host: `<dbname>.databaseasp.net` (contoh: `db90499.databaseasp.net`)
   - port: `5432`, database: `<dbname>`, user: `<dbname>`, password: hasil generate panel
3. Bentuk connection string Npgsql (key-value) untuk `CONNECTIONSTRINGS__DEFAULT`:

   ```text
   Server=<host>.databaseasp.net;Port=5432;Database=<dbname>;User Id=<dbname>;Password=<password>;
   ```

   > Jangan menaruh connection string di repo/chat. Npgsql tidak menerima format `postgresql://...`. Akses lokal dari komputer pengembang ke database ini umumnya dinonaktifkan; koneksi berhasil dari website MonsterASP karena berada di jaringan internal yang sama. Koneksi melalui **PgBouncer transaction pooling** — Npgsql/EF Core berjalan normal, tetapi hindari fitur sesi seperti `SET`, `PREPARE`, `LISTEN`, temp table, atau advisory lock.

## 3. Tambahkan environment variable

Di website MonsterASP buka **Scripting → ASP.NET / .NET → Environment variables** (tautan juga tampil sebagai `0 environment variables` di halaman Scripting). Isi **Name** dan **Value**, lalu klik **Add** untuk setiap baris. Nilai rahasia disamarkan di daftar; simpan salinan di password manager. Menyimpan variabel me-recycle application pool secara otomatis.

**Rahasia — jangan dibagikan/di-commit:**

| Variable | Nilai |
| --- | --- |
| `CONNECTIONSTRINGS__DEFAULT` | Connection string Npgsql dari langkah 2 |
| `JWT__KEY` | String acak minimal 32 karakter (disarankan 64 hex; lihat perintah di bawah) |
| `SEED__ADMIN__PASSWORD` | Password Admin Sistem, minimal 12 karakter (hanya dipakai saat database kosong) |

**Non-rahasia (wajib untuk Production):**

| Variable | Nilai |
| --- | --- |
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `TENANT__ENFORCE` | `false` |
| `TENANT__ROOTDOMAIN` | `amanira.id` |
| `MEDIA__ROOTPATH` | `App_Data\media` |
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

Catatan penting:

- Gunakan `MEDIA__ROOTPATH=App_Data\media` (path Windows/IIS, **bukan** `/data/media`). Folder `App_Data` berada di root aplikasi `/wwwroot`.
- Backend **menolak start di Production** jika `JWT__KEY` masih kunci pengembangan atau informasi pembayaran langganan (`SUBSCRIPTION__*`) masih kosong/placeholder. Isi semua tabel di atas.
- **Jangan** mengisi `SEED__DEMODATA=true` di Production — backend sengaja menolaknya. Tenant demo publik (`demo`, Masjid Al-Amanah) dibuat otomatis oleh seeding production tanpa akun berpassword yang diketahui.
- `SEED__*` hanya dipakai saat database masih kosong; setelah startup pertama berhasil, variabel `SEED__*` boleh dihapus. Menghapusnya tidak mengubah akun yang sudah ada (termasuk password Admin Sistem). Jika perlu reset password Admin Sistem, lakukan lewat menu **Kelola Pengguna** di panel atau langsung di database.
- Jangan pernah memakai akun/kata sandi Development (`Amanira2026!`) di deployment publik.

Contoh membuat `JWT__KEY` 64 hex di PowerShell (kompatibel Windows PowerShell 5.1 & PowerShell 7):

```powershell
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$b = New-Object byte[] 32
$rng.GetBytes($b)
$rng.Dispose()
([BitConverter]::ToString($b) -replace '-', '').ToLower()
```

## 4. Deploy backend lewat Git deploy MonsterASP

1. Di website MonsterASP buka **Deploy → Git deploy** (`/app/site/site/git?guid=...`).
2. Isi **GitHub repository URL** dengan `https://github.com/bagusseptiady/amanira.git`, lalu klik **Load** dan pilih branch **`main`**.
3. Pilih tipe deploy **Build .NET app** (MonsterASP menjalankan `dotnet publish` di server staging, lalu menyalin hasilnya ke `/wwwroot`).
4. Klik **Enable Git deploy**. Ini hanya menautkan repo; situs live belum berubah.
5. Pada bagian **Build & publish**, pilih project **`backend\Amanira.Api\Amanira.Api.csproj`**.
6. Klik **Pull latest** (konfirmasi dialog *“Update from repository (git pull)?”*), tunggu notifikasi *Repository was updated (pull)*.
7. Klik **Build & publish**. Build berjalan di background; pantau **RECENT BUILDS** sampai muncul `Restored ...`, `Publish OK`, `Promote completed`, dan status **Success**. Saat promosi, MonsterASP memasang `app_offline` sementara lalu menyalin hasil publish ke `/wwwroot`.
8. Kunjungi backend untuk memicu startup/migrasi/seeding (permintaan pertama bisa lambat 30–60 detik; ulangi bila 503/502):

   ```text
   http://amanira.runasp.net/api/health
   ```

   Harus membalas `{"status":"ok","service":"Amanira.Api",...}`.

   ```text
   http://amanira.runasp.net/api/mosques
   ```

   Harus berisi minimal `demo` (**Masjid Al-Amanah**, `isDemo:true`) dan `masjid-al-ikhlas` (**Masjid Al-Ikhlas**, `isDemo:false`).

Catatan deploy MonsterASP:

- **Paket Free tidak punya auto-deploy.** Setiap push ke `main` tidak otomatis terpasang; buka Git deploy → **Pull latest** → **Build & publish**. Auto-deploy via webhook adalah fitur Premium.
- Jika halaman Git deploy belum menampilkan pemilih project, muat ulang halaman setelah Git deploy diaktifkan.
- Environment variable yang disimpan di panel tidak ikut tertimpa deploy. File upload di `App_Data\media` juga tetap ada setelah Build & publish ulang (sudah diuji: upload foto → build & publish ulang → file dan record database tetap tersedia).
- Jika build server gagal, buka log di **RECENT BUILDS** / **Logs → Error and access logs**. Alternatif: publish di komputer lalu unggah via **Files → File manager** atau **FTP/SFTP**:

  ```powershell
  dotnet publish backend/Amanira.Api -c Release -o .\publish-api
  ```

  Unggah isi folder `publish-api` ke `/wwwroot`, pastikan `web.config` ikut terunggah.

## 5. Aktifkan HTTPS di MonsterASP (manual via tiket untuk paket Free)

Pada paket **Free**, HTTPS **tidak langsung aktif**. Halaman **HTTPS → SSL certificates** menampilkan `HTTP only`; menu **Enable HTTPS → Let's Encrypt** menjelaskan bahwa HTTPS otomatis hanya untuk Premium dan paket Free perlu aktivasi manual lewat support ticket.

1. Buka **Support → New support ticket** (atau **Open Support ticket** dari halaman Let's Encrypt).
2. Isi:
   - **Related service**: pilih website `<site>.runasp.net` (bukan General).
   - **Subject**: mis. `Free plan: request manual HTTPS (Let's Encrypt) for amanira.runasp.net`
   - **Body**: minta penerbitan sertifikat Let's Encrypt dan aktivasi HTTPS untuk domain `<site>.runasp.net`; sebutkan nama website dan tiket terkait.
3. Tunggu balasan via email/dashboard. Tiket yang sedang berjalan untuk deployment contoh: kode `F40J-O09J-Q06H` (status *Waiting for support*).
4. Setelah sertifikat aktif, verifikasi:

   ```powershell
   curl.exe -sS -i https://amanira.runasp.net/api/health
   ```

   Lalu (opsional, disarankan) aktifkan **Force redirect to HTTPS / HTTPS redirect** di halaman HTTPS website.

**Sementara HTTPS belum aktif:** gunakan `http://<site>.runasp.net` sebagai `API_ORIGIN` di Cloudflare Pages. Browser tetap mengakses Cloudflare lewat HTTPS, tetapi segmen Cloudflare → origin berjalan lewat HTTP tanpa enkripsi; ini **hanya dapat diterima untuk demo**, karena token login/password ikut terkirim pada segmen tersebut. Setelah HTTPS aktif, segera ubah `API_ORIGIN` menjadi `https://<site>.runasp.net` dan **Retry deployment** di Cloudflare Pages.

## 6. Deploy frontend ke Cloudflare Pages

1. Buka https://dash.cloudflare.com → **Workers & Pages** → buat project **Pages** → **Connect to Git** → pilih repo `bagusseptiady/amanira` → branch produksi `main`.
2. Isi konfigurasi build:

   | Pengaturan | Nilai |
   | --- | --- |
   | Framework preset | None (atau Vite) |
   | Root directory | `frontend` |
   | Build command | `npm ci && npm run build` |
   | Build output directory | `dist` |

3. Tambahkan **Environment variables** untuk **Production** (dan **Preview** bila mau):

   | Variable | Nilai |
   | --- | --- |
   | `API_ORIGIN` | `https://amanira.runasp.net` setelah HTTPS aktif — sementara ini `http://amanira.runasp.net` |
   | `NODE_VERSION` | `22` |

   `API_ORIGIN` harus tanpa garis miring akhir. Variabel ini dibaca oleh Pages Function saat request `/api/*`, bukan saat build frontend.

4. Klik **Save and Deploy**. Cloudflare otomatis men-deploy:
   - `frontend/functions/api/[[path]].js` — proxy `/api/*` ke `API_ORIGIN`,
   - `frontend/public/_redirects` — fallback SPA ke `index.html`,
   - `frontend/public/_headers` — header keamanan dasar.
5. Buka URL bawaan Cloudflare, mis. **`https://amanira.pages.dev/`**.

**Mengubah environment variable / URL backend yang sudah berjalan:**

1. Buka project Pages → **Settings → Build → Production** (UI Cloudflare saat ini memisahkan `/pages/view/<project>/settings/production`).
2. Pada bagian **Variables and secrets**, edit nilai `API_ORIGIN` → **Save** (nilai bisa langsung diedit di baris tabel).
3. Buka **Deployments** → menu **More actions** pada deployment produksi → **Retry deployment** agar Pages Function memakai nilai baru.
4. Deployment ulang juga terpicu otomatis saat push ke `main` (Cloudflare Pages auto-deploy aktif).

## 7. Verifikasi

1. **Proxy API**: `https://amanira.pages.dev/api/health` → `200` `{"status":"ok",...}`.
2. **Daftar masjid**: `https://amanira.pages.dev/api/mosques` → ada `demo` (`isDemo:true`) dan `masjid-al-ikhlas` (`isDemo:false`). Seeder tidak menjalankan ulang demo setelah tenant demo ada.
3. **Portal publik** di Edge: buka `https://amanira.pages.dev/` → tampil **Masjid Al-Amanah** dengan label **Data Ilustratif**, banner pengumuman, laporan, transaksi, dan QRIS contoh; cek menu **Transaksi**, **Laporan**, **Tentang Masjid**, serta pemilih masjid untuk **Masjid Al-Ikhlas** (masih kosong).
4. **Demo baca-saja**:
   - Bendahara: `https://amanira.pages.dev/pengurus/demo-login?role=bendahara`
   - Ketua: `https://amanira.pages.dev/pengurus/demo-login?role=ketua`
   - Pastikan muncul badge **Mode Demo** dan aksi tulis dinonaktifkan; API menolak tulis demo dengan `403`.
5. **Login Admin Sistem**: `https://amanira.pages.dev/pengurus/login` dengan `admin@amanira.id` dan `SEED__ADMIN__PASSWORD`. Di **Konten Portal**, pilih **Masjid Al-Ikhlas**, unggah foto uji, pastikan tampil di portal publik `/tentang` atau `/api/mosques/masjid-al-ikhlas/content`, lalu hapus kembali. Uji ini sekaligus memastikan folder `App_Data\media` dapat ditulis dan disajikan lewat proxy Pages.
6. **Uji cepat API (opsional)** — skrip `smoke-amanira.mjs` yang dipakai saat deployment menguji 23 pemeriksaan (health, masjid, login demo/Admin, penolakan tulis demo `403`, upload/baca/hapus media, order langganan).

## 8. Operasional & pemeliharaan

- **Update aplikasi**: commit & push ke `main` → di MonsterASP buka **Git deploy → Pull latest → Build & publish**. Cloudflare Pages men-deploy frontend otomatis. (Di paket Free MonsterASP tidak ada auto-deploy.)
- **Mengubah environment variable**: lakukan di **Scripting → Environment variables**; simpan = recycle app pool. Cek **Logs → Error and access logs** bila startup gagal.
- **Memutar rahasia**: ganti `JWT__KEY` (semua sesi login lama otomatis tidak valid), ganti password Admin Sistem lewat panel **Kelola Pengguna** (mengubah `SEED__ADMIN__PASSWORD` tidak mengubah akun lama). Jangan pernah commit nilai rahasia.
- **Backup**: paket Free MonsterASP **tidak menyediakan backup harian**. Database dan `App_Data\media` perlu di-backup manual bila dipakai untuk data nyata. Untuk mengunduh database, aktifkan akses eksternal sementara atau gunakan `pg_dump` dari lingkungan yang diizinkan; unduh folder `App_Data\media` via File manager/FTP.
- **Batas resource Free**: 256 MB RAM, 5 GB disk, region EU/Jerman (latensi dari Indonesia lebih tinggi daripada VPS Singapura/Jakarta), PostgreSQL ±1 GB, tanpa Docker/SSH/CLI git di server.
- **Jika URL/DB berubah**: perbarui `CONNECTIONSTRINGS__DEFAULT` (jika pindah DB), atau `API_ORIGIN` di Cloudflare Pages (jika backend pindah URL), lalu redeploy frontend.
- **Membersihkan deployment lama**: aplikasi Back4app lama dan project Neon lama tidak dipakai lagi; hapus/rotasi kredensialnya bila sudah tidak diperlukan.

## Batasan & keamanan demo gratis

- **Tanpa subdomain per masjid.** `pages.dev` tidak mendukung wildcard subdomain; frontend berjalan dalam mode lokal (`/?mosque=<slug>`) dengan pemilih masjid.
- **Halaman landing/langganan pusat tidak tampil** di `pages.dev`; yang tampil adalah portal publik gaya lokal. Endpoint API langganan tetap ada, tetapi bukan lewat landing pusat.
- **HTTPS origin manual.** Sampai tiket MonsterASP selesai, `API_ORIGIN` memakai `http://<site>.runasp.net` dari Cloudflare Pages. Ini hanya untuk demo; jangan pakai untuk data keuangan nyata sebelum HTTPS origin aktif dan `API_ORIGIN` diganti ke `https://`.
- **Media tidak dijamin abadi.** Pada pengujian ini `App_Data\media` bertahan setelah rebuild/publish dan file lama tetap tersaji, tetapi paket Free tidak punya backup; jangan jadikan satu-satunya salinan aset penting.
- **Uji coba 14 hari.** Masjid awal (`Masjid Al-Ikhlas`) mendapat trial 14 hari; setelah itu panel pengurusnya terkunci hingga Admin Sistem memperpanjang lewat **Kelola Masjid**. Portal publik tetap online.
- **`TENANT__ENFORCE=false` hanya untuk demo.** Jangan gunakan konfigurasi ini untuk data keuangan nyata atau multi-tenant publik.
- **Rahasia hanya di dashboard MonsterASP**, bukan di repo. Jangan pernah mengirim connection string/password melalui chat atau issue publik.
- **Database gratis** dipakai bersama resource shared dan memakai PgBouncer; tidak untuk backup produksi.

## Pindah ke domain + VPS nanti

1. Siapkan domain (mis. `amanira.id`) dan VPS, ikuti **Deploy ke VPS (Production)** di README (`docker-compose.prod.yml`, Caddy, `Tenant__Enforce=true`, volume media persisten, backup terenkripsi).
2. Arahkan DNS domain ke Cloudflare lalu ke IP VPS (record `A @` dan `A *`).
3. Jika data demo di PostgreSQL MonsterASP ingin dibawa: `pg_dump` dari database tersebut, restore ke PostgreSQL VPS sebelum `api` dijalankan, atau mulai dari database kosong dengan seed production.
4. Hapus/hentikan project Pages, website MonsterASP, dan database demo (atau biarkan sebagai staging terpisah dengan database sendiri). Jangan lupa memutar semua rahasia yang pernah terekspos.

## Uji lokal (opsional)

Proxy Pages Function bisa diuji tanpa akun Cloudflare dengan API lokal di `http://localhost:5100`:

```powershell
# dari root repo, dengan backend lokal berjalan di http://localhost:5100
node C:\path\ke\test-pages-function.mjs
```

Atau dengan Wrangler (jika terpasang):

```powershell
cd frontend
npm run build
npx wrangler pages dev dist --binding API_ORIGIN=http://localhost:5100
```
