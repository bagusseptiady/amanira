# AMANIRA — Portal Transparansi & Langganan Keuangan Masjid

AMANIRA adalah aplikasi web full-stack untuk mempublikasikan laporan keuangan masjid secara transparan kepada jamaah, sekaligus menyediakan panel internal bagi pengurus DKM. Alur kerjanya memisahkan pencatatan dan persetujuan: **Bendahara DKM** mencatat dan mengajukan transaksi, lalu **Ketua DKM** yang menyetujui dan mempublikasikannya ke portal publik.

Produk berjalan sebagai layanan **multi-masjid berlangganan** di domain utama `amanira.id`:

- **Halaman utama & langganan (`amanira.id`)** — halaman publik berisi penawaran paket (satu paket: **Rp50.000/bulan** atau **Rp500.000/tahun**, dengan **uji coba gratis 14 hari**), formulir pemesanan langganan, ajakan mencoba demo, direktori masjid terdaftar, dan pintu masuk **Admin Sistem**.
- **Portal Publik masjid (`<slug>.amanira.id`)** — Beranda (carousel **banner pengumuman** dari pengurus, ringkasan keuangan, dan bagian **QRIS Sedekah/Infak**), Riwayat Transaksi, Detail Transaksi, Laporan Keuangan (Bulanan & Tahunan, unduh PDF), serta Tentang Masjid (termasuk **galeri foto** dan foto sampul masjid).
- **Panel Pengurus (`<slug>.amanira.id/pengurus`)** — Login pengurus dan dasbor pengelolaan antrean publikasi yang tampil sesuai peran: **Bendahara DKM** mencatat transaksi serta memverifikasi/menolak konfirmasi donasi QRIS lewat menu **Donasi QRIS**, **Ketua DKM** menyetujui & mempublikasikan transaksi (termasuk transaksi dari donasi QRIS yang sudah diverifikasi Bendahara) serta mengelola **Konten Portal** (banner pengumuman, galeri/foto sampul, QRIS sedekah/infak). Panel dikunci bila langganan masjid berakhir (setelah masa tenggang), sementara portal publiknya tetap online.
- **Panel Admin Sistem (`amanira.id/pengurus`)** — memantau ringkasan publikasi, mengelola **Order Langganan** (verifikasi transfer manual, aktivasi/perpanjangan), **Kelola Masjid** (tambah/edit/hapus masjid, perpanjang langganan), **Kelola Pengguna** (Bendahara DKM / Ketua DKM / Admin Sistem), dan **Konten Portal** untuk masjid mana pun (memilih masjid lewat dropdown; tenant demo baca-saja).
- **Demo publik (`demo.amanira.id`)** — tenant contoh terisolasi berisi data ilustratif yang bisa dilihat sebagai portal publik maupun panel pengurus (Bendahara DKM / Ketua DKM) dalam mode **hanya lihat** tanpa perlu kata sandi.

> **Lingkungan pengembangan (Development):** data masjid, transaksi, laporan, dan akun contoh (`Amanira2026!`) hanya dibuat pada seed demo Development. **Production tidak pernah membuat masjid/transaksi/akun demo dengan kata sandi yang diketahui.** Tenant demo publik (`demo.amanira.id`) tetap dibuat di Production sebagai produk contoh tanpa kata sandi yang diketahui — lihat bagian [Deploy ke VPS (Production)](#deploy-ke-vps-production).

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 18 + TypeScript + Vite + React Router + Tailwind CSS v3 |
| Backend | ASP.NET Core Web API (.NET 9), Entity Framework Core, Npgsql |
| Autentikasi | JWT Bearer untuk endpoint admin |
| Database | PostgreSQL 16 (Docker) |
| Laporan PDF | jsPDF + jspdf-autotable (dimuat dinamis di browser) |
| Tipografi & Ikon | Plus Jakarta Sans, Inter, Material Symbols Outlined (Google Fonts) |

## Struktur Proyek

```
Amanira/
├── backend/
│   └── Amanira.Api/
│       ├── Controllers/        # PublicMosquesController, AdminController, AdminContentController,
│       │                       #   MediaController, AdminSystemController, SubscriptionController,
│       │                       #   AdminSubscriptionController, SubscriptionStatusController, DemoController
│       ├── Data/               # AppDbContext, DbSeeder, Migrations
│       ├── Dtos/               # PublicDtos, AdminDtos, SubscriptionDtos
│       ├── Models/             # Mosque, Transaction, Category, ReportPeriod, User, Announcement,
│       │                       #   MosquePhoto, QrisDonation, SubscriptionPlan, SubscriptionOrder
│       │                       #   + Constants (Roles, QrisDonationStatuses)
│       ├── Services/           # TokenService (JWT), Tenant (isolasi host, kunci langganan,
│       │                       #   demo read-only), Subscriptions (evaluasi & perpanjangan),
│       │                       #   MosqueProvisioning (pembuatan masjid + periode laporan),
│       │                       #   MediaStorage (penyimpanan upload lokal yang aman)
│       ├── App_Data/media/     # Upload media development (banner, foto, QRIS) — di-ignore git
│       ├── Program.cs          # Konfigurasi, rate limit, validasi production, seeding
│       ├── Dockerfile          # Image production API (.NET 9 Runtime)
│       └── appsettings.json
├── frontend/
│   ├── functions/api/          # Cloudflare Pages Function: proxy /api/* ke backend (demo gratis)
│   ├── public/images/          # Aset gambar bawaan (hero-mosque.jpg, sample-qris.png)
│   ├── public/_redirects       # SPA fallback Cloudflare Pages
│   ├── public/_headers         # Header keamanan dasar Cloudflare Pages
│   ├── src/
│   │   ├── api/                # client.ts (termasuk upload multipart), types.ts
│   │   ├── components/         # PublicLayout, AnnouncementBanner, QrisDonationSection, AdminShell,
│   │   │                       #   SubscriptionNotices, Modal, TxDetailModal, Icon, Logo
│   │   ├── context/            # AuthContext, MosqueContext, SubscriptionContext, ToastContext
│   │   ├── lib/                # format.ts, tenant.ts (deteksi host, URL demo), adminNav.ts,
│   │   │                       #   reportPdf.ts (unduh PDF)
│   │   └── pages/              # CentralLanding, DemoLogin, AdminSubscriptions, AdminContent,
│   │                           #   Home, Transactions, Detail, Reports, Profile, AdminLogin,
│   │                           #   AdminDashboard, AdminMosques, AdminUsers, 404
│   ├── index.html
│   ├── tailwind.config.js      # Design token dari desain Stitch
│   └── vite.config.ts          # Proxy /api → http://localhost:5100
├── deploy/
│   ├── caddy/                  # Dockerfile + Caddyfile (SPA, proxy /api, TLS wildcard)
│   ├── backup/                 # backup-db.sh, verify-restore.sh, backup.env.example
│   ├── cloudflare-pages-monsterasp.md # Panduan utama deploy demo gratis Pages + MonsterASP + PostgreSQL (tanpa kartu)
│   ├── cloudflare-pages-back4app.md   # Referensi lama: Pages + Back4app + Neon (URL free kedaluwarsa 60 menit)
│   └── cloudflare-pages-render.md     # Alternatif: Pages + Render + Neon (perlu verifikasi kartu)
├── screens/                    # Referensi layar desain
├── docker-compose.yml          # PostgreSQL 16 development (container amanira-db)
├── docker-compose.prod.yml     # Stack VPS: db + api + caddy
├── render.yaml                 # Blueprint Render free untuk backend demo
├── .env.example                # Contoh environment production
└── README.md
```

## Prasyarat

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (untuk PostgreSQL)
- [.NET SDK 9.0](https://dotnet.microsoft.com/download)
- [Node.js](https://nodejs.org/) 20+ dan npm

## Cara Menjalankan

### 1. Jalankan database PostgreSQL

```bash
docker compose up -d
```

Container `amanira-db` akan berjalan di `localhost:5432` dengan database `amanira` (user & password: `amanira`).

### 2. Jalankan backend

```bash
dotnet run --project backend/Amanira.Api
```

- API berjalan di **http://localhost:5100** (lihat `backend/Amanira.Api/Properties/launchSettings.json`).
- Saat pertama kali berjalan, backend otomatis menerapkan migrasi EF Core dan menjalankan seeder (kategori, paket langganan, 3 masjid contoh + tenant demo publik `demo`, akun pengurus Bendahara DKM & Ketua DKM, akun Admin Sistem, periode laporan, dan transaksi contoh — termasuk transaksi berstatus `pending` untuk antrean persetujuan Ketua DKM).
- Akun Admin Sistem, akun Ketua DKM, paket langganan, dan tenant demo juga dipastikan tersedia secara idempoten pada database yang sudah pernah di-seed (tanpa reset data).
- Pada Development, tiga masjid contoh dianggap berlangganan aktif (masa aktif 2 tahun) agar lingkungan lokal tidak mengunci diri sendiri; masa uji coba/kedaluwarsa dapat diuji lewat data `Mosques.TrialEndsAt` / `SubscriptionEndsAt`.
- Cek kesehatan API: `GET http://localhost:5100/api/health`.

### 3. Jalankan frontend

```bash
cd frontend
npm install
npm run dev
```

Buka **http://localhost:5173**. Permintaan `/api/*` diteruskan otomatis ke backend oleh proxy Vite.

> Di `localhost`/`127.0.0.1` mode pengembangan bersifat **lokal**: frontend menampilkan portal masjid dengan pemilih masjid di header (`?mosque=<slug>`), bukan halaman utama `amanira.id`. Untuk mencoba halaman utama/landing dan demo dengan perilaku subdomain di mesin lokal, jalankan Chrome/Edge dengan pemetaan host, misalnya:
> `chrome.exe --host-resolver-rules="MAP amanira.id 127.0.0.1, MAP *.amanira.id 127.0.0.1"`
> lalu buka `http://amanira.id:5173/` (landing), `http://al-ikhlas.amanira.id:5173/` (portal masjid), dan `http://demo.amanira.id:5173/` (demo). Backend Development tidak menegakkan host (`Tenant__Enforce=false`) sehingga semua host dilayani; di Production penegakan host selalu aktif.

## Akun Pengurus (Hasil Seeder)

Semua akun di bawah ini **hanya dibuat pada mode Development** (seed demo) dan **tidak pernah dibuat di Production**. Kata sandi: **`Amanira2026!`**

| Masjid | Nama Pengurus | Peran | Email |
| --- | --- | --- | --- |
| Masjid Al-Ikhlas (Tebet, Jakarta Selatan) | Admin AMANIRA | Admin Sistem | `admin@amanira.id` |
| Masjid Al-Ikhlas (Tebet, Jakarta Selatan) | H. Ahmad Fauzan, S.E. | Bendahara DKM | `bendahara@masjidalikhlas-tebet.id` |
| Masjid Al-Ikhlas (Tebet, Jakarta Selatan) | KH. Ahmad Fauzi, Lc. | Ketua DKM | `ketua@masjidalikhlas-tebet.id` |
| Masjid Al-Falah (Menteng, Jakarta Pusat) | Hj. Siti Rahmawati | Bendahara DKM | `bendahara@masjidalfalah-menteng.id` |
| Masjid Al-Falah (Menteng, Jakarta Pusat) | Drs. H. Abdul Rahman, M.Pd. | Ketua DKM | `ketua@masjidalfalah-menteng.id` |
| Masjid Baitul Hikmah (Kemang, Jakarta Selatan) | Muhammad Rizky Pratama | Bendahara DKM | `bendahara@masjidbaitulhikmah-kemang.id` |
| Masjid Baitul Hikmah (Kemang, Jakarta Selatan) | Ir. H. Bambang Prasetyo | Ketua DKM | `ketua@masjidbaitulhikmah-kemang.id` |

Masuk melalui **http://localhost:5173/pengurus/login** (atau halaman login subdomain masing-masing di Production).

**Akun tenant demo** (dibuat di Development maupun Production, **tanpa kata sandi yang diketahui** — hash acak):

| Tenant | Nama | Peran | Email |
| --- | --- | --- | --- |
| Masjid Al-Amanah (`demo`) | Rahmat Hidayat, S.E. | Bendahara DKM | `demo.bendahara@amanira.id` |
| Masjid Al-Amanah (`demo`) | H. Abdullah Syafi'i, M.A. | Ketua DKM | `demo.ketua@amanira.id` |

Akun demo **tidak dapat login lewat halaman login biasa**. Di Development, buka `/pengurus/demo-login?role=bendahara&mosque=demo` (atau `role=ketua`). Di Production, buka `https://demo.amanira.id/pengurus/demo-login?role=bendahara` atau klik tombol **Masuk Demo** di `https://amanira.id`.

- **Bendahara DKM** mencatat transaksi baru (tersimpan berstatus `pending`) dan mengajukannya kepada Ketua DKM. Dasbor Bendahara hanya menampilkan tombol **Catat Transaksi Baru**; transaksi yang menunggu ditandai "Menunggu Ketua DKM" tanpa tombol persetujuan. Endpoint `POST /api/admin/transactions/{id}/approve` membalas `403 Forbidden` untuk peran ini. Bendahara DKM juga memverifikasi atau menolak konfirmasi donasi QRIS dari jamaah lewat menu **Donasi QRIS** (`/pengurus/donasi`): **Verifikasi** membuat transaksi pemasukan `pending` yang masuk antrean Ketua DKM, sedangkan **Tolak** menandai konfirmasi ditolak tanpa membuat transaksi.
- **Ketua DKM** meninjau antrean transaksi yang diajukan Bendahara DKM (termasuk transaksi hasil verifikasi donasi QRIS) lalu menekan **Setujui & Publikasikan**. Dasbor Ketua tidak menampilkan tombol pencatatan; endpoint `POST /api/admin/transactions` membalas `403 Forbidden` untuk Ketua. Laporan publik yang dipublikasikan mencatat nama & peran penyetuju (`Ketua DKM`). Menu **Donasi QRIS** (`/pengurus/donasi`) hanya menampilkan status konfirmasi secara baca-saja (tanpa tombol verifikasi/tolak) dengan tautan ke antrean publikasi.
- **Admin Sistem** melihat menu tambahan **Order Langganan**, **Kelola Masjid**, dan **Kelola Pengguna** di header Panel Pengurus untuk memproses order langganan, mengelola masjid & langganannya, serta mengelola akun pengurus. Di dasbor publikasi, Admin Sistem hanya memantau ringkasan dan antrean (tanpa tombol catat maupun setujui). Menu dan rute khusus ini tersembunyi dari peran lain; pada subdomain masjid, rute tersebut dialihkan ke `/pengurus`, dan endpoint khusus Admin Sistem membalas `403 Forbidden` untuk peran lain. Di tab **Konfirmasi Donasi** pada menu **Konten Portal**, Admin Sistem dapat memverifikasi atau menolak konfirmasi donasi QRIS sebagai fallback (tenant demo tetap baca-saja).
- Peran yang dikenali sistem: `Bendahara DKM`, `Ketua DKM`, `Admin Sistem` (konstanta `Roles` di backend). Setiap pengurus hanya melihat data masjid miliknya sendiri; Admin Sistem mengelola direktori masjid, langganan, dan pengguna lintas masjid.

## Langganan, Uji Coba Gratis, & Demo

### Paket dan pembayaran

- Hanya ada **satu paket**: **Paket Masjid AMANIRA** (`SubscriptionPlan.Code = "masjid"`), harga **Rp50.000/bulan** atau **Rp500.000/tahun**, dengan **uji coba gratis 14 hari**.
- Pembayaran memakai **transfer manual + verifikasi & aktivasi oleh Admin Sistem** (belum ada payment gateway).
- Informasi rekening dan kontak konfigurasi-driven di bagian `Subscription` (`Subscription__BankName`, `Subscription__BankAccountNumber`, `Subscription__BankAccountHolder`, `Subscription__ContactEmail`, `Subscription__ContactWhatsApp`). Development memakai nilai di `appsettings.Development.json` (terisi rekening resmi **BCA `7115271211` a.n. BAGUS SEPTIADY**, kontak `baguseptiady@gmail.com`, dan WhatsApp `6285887081075`); nilai yang sama harus diisikan ke `SUBSCRIPTION_*` di `.env` production. Nomor WhatsApp lokal (`0858…`, `858…`, `+62 858…`) dinormalisasi otomatis menjadi `62858…` agar tautan `wa.me` valid. **Production menolak start** bila nilai kosong atau masih placeholder (`1234567890`, `6281234567890`).
- Pengunjung memesan lewat formulir di halaman utama `amanira.id` (`#pesan`): nama masjid, area, alamat, nama narahubung, WhatsApp, email, pilihan siklus bulanan/tahunan, dan catatan opsional. Permintaan valid disimpan sebagai order dengan nomor `ORD-yyyyMMdd-XXXX` dan pengunjung langsung menerima instruksi transfer + tautan konfirmasi WhatsApp/email.
- `POST /api/subscription/orders` dibatasi **6 permintaan per 10 menit per IP** (`429`). Permintaan duplikat (email + nama masjid sama, status `pending`/`contacted`, dalam 7 hari terakhir) dibalas `409`.
- Halaman publik `GET /api/subscription/plans` dan `POST /api/subscription/orders` hanya tersedia di host pusat (`amanira.id`); di subdomain masjid dibalas `404`.

### Alur order di Admin Sistem

- Menu **Order Langganan** (`/pengurus/langganan`) menampilkan kartu ringkasan, filter status, pencarian, tabel desktop, dan kartu mobile. Detail order dibuka dalam modal untuk mengubah status dan catatan admin.
- Status order: `pending` (**Baru**), `contacted` (**Dihubungi**), `paid` (**Sudah Bayar**), `activated` (**Aktif**), `rejected` (**Ditolak**), `cancelled` (**Dibatalkan**).
- Tombol **Aktifkan** pada order yang sudah dibayar membuka modal aktivasi:
  - **Buat masjid baru** (default): masjid dibuat dari data order (slug otomatis dari nama masjid, saldo awal opsional), masa uji coba tidak dipertahankan — masa berbayar dihitung mulai saat aktivasi (1 bulan atau 1 tahun sesuai siklus order). Nama masjid yang sudah terdaftar dibalas `409`.
  - **Gunakan masjid yang sudah ada**: memperpanjang masa aktif masjid terpilih mulai dari akhir masa aktif berjalan (atau sekarang bila sudah lewat), dan menghapus sisa masa uji coba.
- Order yang sudah `activated`, `rejected`, atau `cancelled` tidak dapat diaktifkan/diubah statusnya.
- **Kelola Masjid** (`/pengurus/masjid`) menampilkan status langganan tiap masjid (pill `Uji Coba Gratis` / `Berlangganan Aktif` / `Masa Tenggang` / `Langganan Berakhir`), tanggal berakhir, dan tombol **Perpanjang** untuk menambah 1 bulan atau 1 tahun secara manual (masa aktif berjalan ditambah dari tanggal berakhir; bila sudah lewat dihitung dari sekarang).
- Masjid pertama yang dibuat oleh seed Production mendapat masa **uji coba 14 hari**; Admin Sistem dapat mengaktifkan/memperpanjangnya kapan saja sebelum atau sesudah masa uji coba berakhir.

### Siklus hidup langganan & penguncian panel

Status dievaluasi di backend dari `Mosques.TrialEndsAt` dan `Mosques.SubscriptionEndsAt` (`Subscriptions.Evaluate`):

| State | Kondisi | Perilaku |
| --- | --- | --- |
| `demo` | `Mosques.IsDemo = true` | Mode hanya lihat tanpa batas waktu (selalu terbuka, semua tulis `403`) |
| `trial` | Belum ada masa berbayar, `TrialEndsAt > sekarang` | Panel terbuka + banner **Uji Coba Gratis** (sisa hari) |
| `active` | `SubscriptionEndsAt > sekarang` | Panel terbuka; banner pengingat bila sisa ≤ 7 hari |
| `grace` | `SubscriptionEndsAt ≤ sekarang` tetapi belum melewati `SubscriptionEndsAt + GraceDays` (default 7 hari, dapat diatur 1–30) | Panel masih terbuka + banner **Masa Tenggang** sampai tanggal `GraceEndsAt` |
| `expired` | Melewati masa tenggang atau masa uji coba sudah habis | **Panel pengurus dikunci** (`Panel Dikunci`), API admin non-status membalas `403` |
| legacy | Kedua tanggal kosong (data sebelum fitur langganan) | Dianggap aktif tanpa tanggal berakhir |

- **Saat langganan berakhir, portal publik masjid tetap online** — hanya panel pengurus yang dikunci. Middleware tenant menolak `/api/admin/*` untuk pengurus non-Admin Sistem dengan `403`, kecuali `GET /api/admin/subscription` dan `GET /api/admin/me` agar UI dapat menampilkan layar kunci. Admin Sistem tidak terpengaruh langganan masjid.
- Setelah Admin Sistem memperpanjang langganan, panel pengurus dapat digunakan kembali tanpa perlu logout.
- Frontend menampilkan banner sesuai state (`SubscriptionNotices`) dan mengganti seluruh isi panel dengan layar **Panel Dikunci** (`Panel Dikunci — Masa aktif langganan telah berakhir`) ketika `isLocked` bernilai true, lengkap dengan tombol ke portal publik dan tombol **Keluar**.
- Endpoint status: `GET /api/admin/subscription` → `{ mosqueId, mosqueSlug, mosqueName, subscription: { state, isDemo, trialEndsAt, subscriptionEndsAt, graceEndsAt, daysRemaining, isLocked } }`.

### Tenant demo publik

- Seed (Development **dan** Production) selalu membuat satu tenant demo: slug `demo` (dapat diubah lewat `Subscription__DemoMosqueSlug` / `SUBSCRIPTION_DEMO_SLUG`), nama **Masjid Al-Amanah**, area Cilandak, Jakarta Selatan, dengan data ilustratif terpublikasi November–Desember 2026 dan 2 transaksi `pending`. Portal demo selalu berlabel **Data Ilustratif**.
- Tenant demo diakses di `demo.<domain>` (mis. `https://demo.amanira.id`): portal publik dapat dibuka bebas, dan tombol **Masuk Demo sebagai Bendahara DKM** / **Ketua DKM** di halaman utama mengarah ke `/pengurus/demo-login?role=...` di subdomain demo lalu login otomatis via `POST /api/demo/login`.
- Sesi demo bersifat **hanya lihat**: middleware menolak semua metode selain `GET`/`HEAD`/`OPTIONS` ke `/api/admin/*` dengan `403` (`"Mode demo hanya untuk melihat tampilan. Perubahan data dinonaktifkan."`). UI menampilkan banner **Mode Demo**, judul **Panel Demo Bendahara DKM / Ketua DKM**, label "Mode demo: hanya lihat", tanpa tombol catat/ajukan/setujui.
- Masjid demo dan akunnya dilindungi di Admin Sistem: edit/hapus masjid demo dibalas `409`, tambah/edit/hapus akun pada masjid demo ditolak (`400`/`409`), dan baris demo di Kelola Masjid hanya menampilkan **Lihat Portal** dengan catatan "Tenant demo dilindungi".
- Tenant demo **tidak ditampilkan** di direktori masjid pada halaman utama `amanira.id`; direktori hanya memuat masjid pelanggan yang terdaftar. `GET /api/mosques` di host pusat juga tidak mengembalikan tenant demo (di Development lokal tetap dikembalikan dengan penanda `isDemo: true` agar portal demo dapat dibuka lewat pemilih masjid).

## Rute Frontend

### Host pusat (`amanira.id` / `www.amanira.id`)

| Rute | Halaman |
| --- | --- |
| `/` | **Halaman utama & langganan** — hero penawaran, fitur, alur kerja, harga bulanan/tahunan (toggle), tombol pesan paket, bagian **Demo** (buka portal demo / masuk demo sebagai Bendahara DKM / Ketua DKM), formulir pemesanan langganan + instruksi transfer manual, direktori masjid terdaftar (`#direktori`), dan pintu masuk Admin Sistem |
| `/pengurus/login` | Halaman masuk **Admin Sistem** (hanya peran Admin Sistem yang diterima di host pusat) |
| `/pengurus` | Panel **Admin Sistem**: ringkasan publikasi, antrean (tanpa aksi catat/setujui) |
| `/pengurus/konten` | **Konten Portal** — pilih masjid lalu kelola banner pengumuman, galeri/foto sampul, QRIS sedekah/infak, dan lihat serta verifikasi/tolak konfirmasi donasi QRIS masjid tersebut (tenant demo tidak dapat dipilih/diubah) |
| `/pengurus/donasi` | Dialihkan ke `/pengurus` — halaman **Donasi QRIS** khusus Bendahara DKM/Ketua DKM di subdomain masjid; Admin Sistem memakai tab Konfirmasi Donasi di Konten Portal |
| `/pengurus/langganan` | **Order Langganan** — daftar/filter/cari order, detail order (status & catatan admin), aktivasi order menjadi masjid baru atau perpanjangan masjid yang ada, perpanjangan manual |
| `/pengurus/masjid` | **Kelola Masjid** — daftar masjid terdaftar beserta status langganan, **Tambah Masjid**, **Edit**, **Perpanjang** (bulanan/tahunan), **Hapus** dengan dialog konfirmasi; baris tenant demo hanya **Lihat Portal** |
| `/pengurus/pengguna` | **Kelola Pengguna** — daftar akun pengurus, **Tambah Pengguna**, **Edit** (kata sandi baru opsional, peran akun sendiri dikunci), **Hapus** dengan konfirmasi; akun tenant demo dilindungi |
| `/pengurus/demo-login` | Pemuatan login demo otomatis (mengalihkan ke subdomain `demo`) |
| `*` | Dialihkan ke `/` |

### Subdomain masjid (`<slug>.amanira.id`) dan Development lokal

| Rute | Halaman |
| --- | --- |
| `/` | Beranda publik — **carousel banner pengumuman** aktif, ringkasan saldo, pemasukan/pengeluaran bulan ini, bagian **QRIS Sedekah/Infak** (bila diaktifkan pengurus) dengan formulir konfirmasi pembayaran, grafik arus kas (6 bulan terakhir / tahunan), rincian kategori, transaksi terbaru; label **Data Terpublikasi** (atau **Data Ilustratif** untuk tenant demo) |
| `/transaksi` | Riwayat transaksi terpublikasi (pencarian keterangan, filter rentang tanggal, kategori, jenis) |
| `/transaksi/:reference` | Detail transaksi publik (mis. `/transaksi/PUB-20261212-01`) |
| `/laporan` | Laporan keuangan; mendukung `?mode=bulanan\|tahunan&period=YYYY-MM\|YYYY` dan unduh laporan **PDF** (A4, kop resmi, ringkasan saldo, rincian kategori, arus kas, dan blok persetujuan) |
| `/tentang` | Profil masjid (dengan foto sampul hasil unggahan bila ada), **galeri foto masjid** dengan penampil lightbox, periode pelaporan, pernyataan transparansi & privasi, kontak resmi |
| `/pengurus/login` | Halaman masuk pengurus masjid (Bendahara DKM / Ketua DKM); **tidak menerima Admin Sistem** |
| `/pengurus/demo-login` | Login demo otomatis (hanya untuk tenant demo; `?role=bendahara\|ketua`) |
| `/pengurus` | Panel pengurus adaptif peran: ringkasan, antrean transaksi; Bendahara DKM dapat mencatat transaksi baru, Ketua DKM dapat menyetujui & mempublikasikan; menampilkan banner status langganan atau layar **Panel Dikunci** saat langganan berakhir |
| `/pengurus/konten` | **Konten Portal** untuk **Ketua DKM** (mengelola banner pengumuman, galeri/foto sampul, QRIS sedekah/infak, dan memantau konfirmasi donasi QRIS masjid sendiri). Bendahara DKM dialihkan ke `/pengurus`; pada tenant demo halaman ini hanya-baca dengan konten contoh |
| `/pengurus/donasi` | **Donasi QRIS** untuk **Bendahara DKM** dan **Ketua DKM**. Bendahara DKM memverifikasi (membuat transaksi pemasukan `pending`) atau menolak konfirmasi pembayaran QRIS dari jamaah; Ketua DKM memantau status terverifikasi dan ditautkan ke antrean **Persetujuan Publikasi** untuk menyetujui & mempublikasikannya. Peran lain dialihkan ke `/pengurus`; pada tenant demo halaman ini hanya-baca tanpa tombol verifikasi/tolak |
| `/pengurus/masjid`, `/pengurus/pengguna`, `/pengurus/langganan` | Dialihkan ke `/pengurus` (menu khusus Admin Sistem hanya ada di host pusat) |
| `*` | Halaman 404 di dalam layout publik |

### Alamat & isolasi tenant

- **Production (satu domain, banyak subdomain):** `amanira.id` (dan `www.amanira.id`) adalah host pusat; setiap masjid punya subdomain sendiri **`<slug>.amanira.id`** (mis. `al-ikhlas.amanira.id`), dan tenant demo di **`demo.amanira.id`**. Frontend mendeteksi penyewa dari `hostname`, dan backend menegakkan isolasi berdasarkan header `Host`/`X-Forwarded-Host` (`Tenant__Enforce=true` di production):
  - Host pusat melayani halaman utama, order langganan, direktori, dan panel **Admin Sistem**. Bendahara/Ketua yang mencoba login lewat host pusat ditolak `403` dengan pesan agar masuk melalui subdomain masjidnya.
  - Host masjid hanya menerima akun pengurus **masjid tersebut** (non-Admin Sistem). Login Admin Sistem atau akun masjid lain ditolak `403`.
  - Sesi yang tersimpan di browser tetapi tidak sesuai host/peran (mis. sisa sesi Al-Ikhlas di host Al-Falah, atau sesi Bendahara di host pusat) otomatis dihapus dan pengguna diminta login ulang.
  - `/api/subscription/*` hanya dilayani di host pusat; host yang tidak dikenal mendapat `404`.
  - Di portal publik tidak ada pemilih masjid; beranda `/` pada subdomain selalu menampilkan masjid pemilik subdomain. Navigasi antar masjid dilakukan dari direktori di `amanira.id`. `/api/mosques` pada host masjid hanya mengembalikan masjid itu sendiri; di host pusat mengembalikan daftar masjid non-demo.
- **Development lokal (`http://localhost:5173`):** pemilih masjid di header tetap tersedia (Masjid Al-Ikhlas, Masjid Al-Falah, Masjid Baitul Hikmah; dapat juga lewat `?mosque=<slug>` termasuk `demo`) dan label data menjadi **Data Ilustratif**. Perilaku tenant hanya aktif mengikuti `Tenant__Enforce`; subdomain lokal dapat diuji dengan `<slug>.localhost` atau pemetaan host Chrome.
- Setelah Admin Sistem menambah/mengaktifkan masjid baru, direktori pusat langsung memuat masjid tersebut; subdomainnya baru aktif setelah DNS wildcard/record tersedia. Untuk pengembangan, subdomain `<slug>.localhost` (mis. `al-ikhlas.localhost`) dapat dipakai tanpa DNS.

## Ringkasan API

Base URL: `http://localhost:5100`

### Publik (tanpa autentikasi)

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/health` | Status layanan (dikecualikan dari pemeriksaan host; tidak memeriksa langganan) |
| `GET` | `/api/mosques` | Daftar masjid publik (slug, nama, area, `isDemo`); di host pusat tanpa tenant demo |
| `GET` | `/api/mosques/{slug}` | Profil masjid |
| `GET` | `/api/mosques/{slug}/overview` | Ringkasan beranda: saldo, total bulan ini, arus kas 6 bulan, rincian kategori, transaksi terbaru |
| `GET` | `/api/mosques/{slug}/transactions` | Daftar transaksi **terpublikasi** |
| `GET` | `/api/mosques/{slug}/transactions/{reference}` | Detail satu transaksi terpublikasi |
| `GET` | `/api/mosques/{slug}/content` | Konten portal publik: banner pengumuman aktif (judul, subjudul, gambar, tautan), galeri foto, URL foto sampul efektif, dan QRIS masjid bila diaktifkan (tanpa data donatur) |
| `POST` | `/api/mosques/{slug}/qris-donations` | Konfirmasi pembayaran QRIS dari jamaah `{ amount, purpose: "Sedekah"\|"Infak", donorName?, note? }`. Hanya membuat baris `QrisDonation` berstatus `pending` (**belum** membuat transaksi pemasukan); respons memuat `reference` (`QRS-YYYYMMDD-XXXXXX`), `transactionReference: null`, nominal, tujuan, status, dan pesan bahwa Bendahara DKM akan memverifikasi lalu Ketua DKM menyetujui & mempublikasikan. Nominal Rp1.000–Rp100.000.000. Rate limit **8 permintaan / 10 menit / IP** (`429`). Tenant demo ditolak `403`; masjid tanpa QRIS `400` |
| `GET` | `/api/media/{mosqueId}/{fileName}` | Menyajikan gambar hasil unggahan (banner, foto masjid, QRIS) dari penyimpanan lokal dengan `Content-Type` gambar dan `X-Content-Type-Options: nosniff`; path divalidasi agar tidak dapat keluar dari folder media |
| `GET` | `/api/mosques/{slug}/reports` | Daftar periode laporan tersedia (bulanan & tahunan) |
| `GET` | `/api/mosques/{slug}/reports/{mode}/{periodKey}` | Laporan keuangan; `mode` = `monthly`/`annual`, `periodKey` = `YYYY-MM` atau `YYYY` |
| `GET` | `/api/subscription/plans` | Paket langganan aktif (harga bulanan/tahunan, `trialDays`, fitur), informasi rekening pembayaran, info kontak, dan info tenant demo. Hanya host pusat; `404` di subdomain masjid |
| `POST` | `/api/subscription/orders` | Mengirim permintaan langganan `{ planCode?, mosqueName, area, address, contactName, contactEmail, contactPhone, billingCycle: "monthly"\|"yearly", notes? }` → order + instruksi pembayaran. Rate limit **6 permintaan / 10 menit / IP** (`429`); duplikat pending/contacted 7 hari → `409`; hanya host pusat |

Contoh: `GET /api/mosques/al-ikhlas/reports/monthly/2026-12`.

Semua endpoint `/api/mosques/*` dan `/api/subscription/*` tidak memeriksa status langganan, sehingga portal publik masjid tetap dapat diakses meski langganan pengurus berakhir.

### Demo (tanpa kata sandi)

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/api/demo/login` | Login demo `{ role: "bendahara"\|"ketua", mosqueSlug? }` → `{ token, expiresAt, user }`. Hanya berhasil untuk tenant demo (`IsDemo=true`) di subdomain demo (atau `mosqueSlug` di Development lokal); host pusat dibalas `404`. Rate limit **20 permintaan / menit / IP** (`429`). Token yang dihasilkan mengikuti peran Bendahara DKM / Ketua DKM masjid demo dan **hanya bisa membaca** (`GET`/`HEAD`/`OPTIONS`; metode lain `403`) |

### Admin (JWT Bearer)

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/api/admin/login` | Login `{ email, password }` → `{ token, expiresAt, user }`. Aturan host berlaku: host pusat hanya untuk `Admin Sistem`, host masjid hanya untuk akun masjid tersebut. Percobaan dibatasi **10 kali per menit per IP**; selebihnya dibalas `429` dengan pesan `Terlalu banyak percobaan masuk. Silakan coba lagi dalam 1 menit.` |
| `GET` | `/api/admin/me` | Data pengurus yang sedang masuk |
| `GET` | `/api/admin/subscription` | Status langganan masjid pengurus yang login (tetap dapat diakses saat panel dikunci) → `{ mosqueId, mosqueSlug, mosqueName, subscription }`; untuk Admin Sistem `state: "admin"` |
| `GET` | `/api/admin/overview` | Ringkasan panel: jumlah pending, terpublikasi bulan ini, saldo, antrean publikasi, transaksi terpublikasi terbaru |
| `GET` | `/api/admin/categories` | Daftar kategori pemasukan/pengeluaran |
| `POST` | `/api/admin/transactions` | Mencatat transaksi baru (status `pending`, belum tampil di portal publik). **Hanya peran `Bendahara DKM`**; peran lain mendapat `403 Forbidden`. |
| `POST` | `/api/admin/transactions/{id}/approve` | Menyetujui & mempublikasikan transaksi (hanya untuk transaksi masjid pengurus yang login). **Hanya peran `Ketua DKM`**; peran lain mendapat `403 Forbidden`. Transaksi yang sudah terpublikasi dibalas `409 Conflict`. Bila transaksi berasal dari konfirmasi donasi QRIS, donasi terkait otomatis ditandai `published` (data lama yang masih `pending` dengan transaksi tertaut ikut ditandai `published`, tanpa menimpa data verifikasi Bendahara) |
| `GET` | `/api/admin/content?mosqueId=` | Konten portal untuk dikelola: banner (termasuk nonaktif), foto, QRIS, dan 100 konfirmasi donasi terbaru. **Hanya `Ketua DKM` dan `Admin Sistem`** (Bendahara DKM `403`). Ketua DKM selalu memakai masjid sendiri; Admin Sistem wajib menyertakan `mosqueId` (tanpa itu `400`) |
| `POST` | `/api/admin/content/banners` | Tambah banner pengumuman (`multipart/form-data`: `title`, `subtitle?`, `linkUrl?`, `isActive?`, `image` JPG/PNG/WEBP maks. 5 MB). Maksimal 8 banner per masjid; tautan harus diawali `/` atau `https://`. Banner baru otomatis mendapat urutan terakhir |
| `PUT` / `DELETE` | `/api/admin/content/banners/{id}` | Ubah banner (field yang sama; `image` opsional untuk mengganti gambar) atau hapus banner beserta gambarnya |
| `POST` | `/api/admin/content/photos` | Unggah foto masjid (`multipart/form-data`: `image`, `caption?`, `isCover?`). Maksimal 24 foto per masjid. Foto pertama otomatis menjadi sampul; `isCover=true` memindahkan sampul ke foto tersebut dan mengganti gambar utama portal |
| `PUT` / `DELETE` | `/api/admin/content/photos/{id}` | Perbarui keterangan / jadikan foto sampul (`{ caption?, isCover }`) atau hapus foto. Bila foto sampul dihapus/dilepas, foto lain (urutan pertama) otomatis menjadi sampul, atau portal kembali memakai gambar bawaan |
| `PUT` / `DELETE` | `/api/admin/content/qris` | Aktifkan/perbarui QRIS (`multipart/form-data`: `image` JPG/PNG/WEBP maks. 5 MB, `merchantName?`) atau hapus QRIS dari portal publik. Menghapus QRIS tidak menghapus konfirmasi donasi yang sudah tercatat |
| `GET` | `/api/admin/donations` | Daftar konfirmasi donasi QRIS (terbaru dulu, maks. 200) beserta `transactionId`, `transactionReference`, dan `transactionStatus` bila transaksi sudah dibuat. **Bendahara DKM dan Ketua DKM** selalu memakai masjid sendiri (`mosqueId` masjid lain → `403`); **Admin Sistem** wajib menyertakan `?mosqueId=` (`400` bila kosong) |
| `POST` | `/api/admin/donations/{id}/verify` | **Verifikasi konfirmasi donasi QRIS** — `pending` → `verified` dan membuat transaksi pemasukan `pending` (`PUB-YYYYMMDD-NN`, kategori `Sedekah`/`Infak Harian`, tanggal mengikuti tanggal konfirmasi WIB) yang masuk antrean persetujuan Ketua DKM. **Hanya `Bendahara DKM`** (dan `Admin Sistem` sebagai fallback; tenant demo ditolak `403`). Donasi yang sudah `verified`/`published`/`rejected` → `409`; donasi lama yang sudah memiliki transaksi tidak dibuatkan transaksi ganda. Ketua DKM `403`; pengurus masjid lain `403` |
| `POST` | `/api/admin/donations/{id}/reject` | **Tolak konfirmasi donasi QRIS** — `pending` → `rejected` tanpa membuat transaksi. Hanya `Bendahara DKM` (dan `Admin Sistem` fallback; tenant demo `403`). Donasi yang sudah diverifikasi/ditolak → `409`; Ketua DKM `403` |

Endpoint konten hanya untuk peran `Ketua DKM` dan `Admin Sistem`; Bendahara DKM mendapat `403`. Ketua DKM tidak dapat menargetkan masjid lain (`mosqueId` berbeda → `403`), dan Admin Sistem tidak dapat mengubah konten tenant demo (`403`; GET konten demo hanya tersedia untuk Ketua demo dan selalu baca-saja). Gambar divalidasi dari ukuran dan magic bytes (bukan sekadar ekstensi); file disimpan di penyimpanan lokal (`Media:RootPath`, default `App_Data/media`, di Docker `/data/media`) dan dihapus saat konten diganti/dihapus.

Endpoint donasi QRIS (`/api/admin/donations*`) memakai aturan peran tersendiri: daftar donasi dapat dibaca `Bendahara DKM`, `Ketua DKM`, dan `Admin Sistem`; verifikasi & penolakan hanya `Bendahara DKM` (ditambah `Admin Sistem` sebagai fallback), sedangkan `Ketua DKM` hanya membaca dan menyetujui transaksi hasil verifikasi melalui `/api/admin/transactions/{id}/approve`. Tenant demo selalu baca-saja.

Endpoint di atas memerlukan header `Authorization: Bearer <token>`. Endpoint baca (`overview`, `categories`) dapat diakses semua peran pengurus yang login dan hanya berlaku untuk masjid milik pengurus tersebut. Pencatatan khusus `Bendahara DKM` dan persetujuan khusus `Ketua DKM`.

Setiap permintaan terautentikasi ke `/api/admin/*` memuat ulang akun dari database dan memperbarui klaim peran/nama, sehingga perubahan peran, pemindahan masjid, atau penghapusan akun oleh Admin Sistem langsung berlaku tanpa menunggu token kedaluwarsa. Token juga terikat pada host tempat ia diterbitkan.

**Penguncian langganan & mode demo di middleware (berlaku untuk semua `/api/admin/*`):**

- Pengurus non-Admin Sistem pada masjid dengan langganan `expired` ditolak `403` (`"Masa aktif langganan masjid ini telah berakhir. Panel pengurus dikunci; hubungi Admin AMANIRA untuk memperpanjang langganan."`), kecuali `GET /api/admin/subscription` dan `GET /api/admin/me`.
- Sesi tenant demo hanya boleh `GET`/`HEAD`/`OPTIONS`; metode lain ditolak `403` (`"Mode demo hanya untuk melihat tampilan. Perubahan data dinonaktifkan."`).
- `/api/health` dikecualikan dari pemeriksaan host agar healthcheck container tetap bekerja.

### Admin Sistem (JWT Bearer, peran `Admin Sistem`)

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/admin/subscription/orders?status=` | Daftar order langganan (terbaru dulu), opsional filter `pending`/`contacted`/`paid`/`activated`/`rejected`/`cancelled` |
| `GET` | `/api/admin/subscription/orders/{id}` | Detail satu order langganan |
| `PUT` | `/api/admin/subscription/orders/{id}` | Memperbarui `{ status?, adminNotes? }`. Status order `activated` tidak dapat diubah; `rejected`/`cancelled` tidak dapat kembali ke status sebelumnya. Mengisi `paidAt` saat status menjadi `paid`; menghapus `paidAt` bila status dibatalkan sebelum dibayar |
| `POST` | `/api/admin/subscription/orders/{id}/activate` | Mengaktifkan order `{ billingCycle?, createMosque?, mosqueId?, openingBalance? }` → order + status langganan masjid. `createMosque=true` (default bila `mosqueId` tidak diisi) membuat masjid baru dari data order dengan slug unik (nama duplikat → `409`) dan masa berbayar dimulai dari sekarang; `mosqueId` mengisi order ke masjid yang sudah ada. Order `activated` → `409`, `rejected`/`cancelled` → `400`. Siklus mengikuti order bila tidak diisi |
| `POST` | `/api/admin/mosques/{id}/subscription/extend` | Memperpanjang langganan masjid secara manual `{ billingCycle: "monthly"\|"yearly" }` → status langganan terbaru. Dasar perhitungan = tanggal berakhir berjalan bila masih aktif, atau sekarang bila sudah lewat; sisa masa uji coba dihapus. Tenant demo ditolak `400` |
| `GET` | `/api/admin/mosques` | Daftar seluruh masjid terdaftar: jumlah akun pengurus, jumlah transaksi terpublikasi/menunggu, saldo kas berjalan, periode & tanggal publikasi terakhir, serta status langganan (`subscription`: `state`, `isDemo`, `trialEndsAt`, `subscriptionEndsAt`, `graceEndsAt`, `daysRemaining`, `isLocked`). Tenant demo diurutkan paling akhir |
| `POST` | `/api/admin/mosques` | Menambah masjid baru `{ name, area, address, phone?, email?, description?, officeHours?, openingBalance? }`. Slug dibuat otomatis dan unik dari nama masjid. Backend membuat `ReportPeriod` bulanan berjalan dan tahunan dengan saldo awal = `openingBalance`, sehingga masjid baru langsung tampil di portal publik. Masjid baru mendapat masa **uji coba 14 hari** (sampai diaktifkan/diperpanjang). Mengembalikan `409` bila nama/slug sudah dipakai. |
| `PUT` | `/api/admin/mosques/{id}` | Memperbarui profil masjid `{ name, area, address, phone?, email?, officeHours?, description? }`. Validasi panjang kolom dan format email; nama duplikat (selain masjid itu sendiri) dibalas `409 Conflict`, masjid tidak ditemukan `404 Not Found`. **Slug tidak berubah** saat nama diedit agar tautan publik tetap valid; saldo awal, periode laporan, dan tanggal langganan tidak ditimpa. Masjid demo dilindungi (`409`). |
| `DELETE` | `/api/admin/mosques/{id}` | Menghapus masjid secara permanen beserta seluruh data turunannya (transaksi, periode laporan, akun pengurus) melalui cascade database. Mengembalikan `204 No Content`, `404` bila tidak ditemukan, `409` bila masjid tersebut adalah masjid akun yang sedang login, masjid terakhir yang tersisa, atau **masjid demo** |
| `GET` | `/api/admin/users` | Daftar seluruh akun pengurus (nama, email, peran, masjid, tanggal dibuat) |
| `POST` | `/api/admin/users` | Membuat akun pengurus `{ name, email, password, role, mosqueId }`. Validasi: email unik (tanpa membedakan huruf besar/kecil), kata sandi minimal 8 karakter, `role` salah satu dari `Bendahara DKM`/`Ketua DKM`/`Admin Sistem`, `mosqueId` harus masjid yang ada dan bukan tenant demo (`400`). Akun langsung dapat digunakan untuk masuk ke Panel Pengurus. Mengembalikan `409` bila email sudah terdaftar. |
| `PUT` | `/api/admin/users/{id}` | Memperbarui akun pengurus `{ name, email, password?, role, mosqueId }`; email dinormalisasi ke huruf kecil, `role` divalidasi terhadap daftar peran baku, `mosqueId` harus ada dan bukan tenant demo. `password` kosong/`null` mempertahankan kata sandi lama; bila diisi minimal 8 karakter. Email duplikat (selain akun itu sendiri) dibalas `409`, akun tidak ditemukan `404`. **Peran akun yang sedang login tidak dapat diubah** (`409 Conflict`); nama/email serta kata sandi akun sendiri tetap dapat diperbarui. Akun tenant demo dan pemindahan akun ke/dari tenant demo ditolak (`409`/`400`). |
| `DELETE` | `/api/admin/users/{id}` | Menghapus akun pengurus secara permanen. Mengembalikan `204 No Content`, `404` bila tidak ditemukan, `409` bila akun tersebut adalah akun yang sedang login atau akun tenant demo. Riwayat transaksi yang pernah dicatat tetap tersimpan (referensi pencatat/penyetuju tidak memakai foreign key). |

Seluruh endpoint `/api/admin/subscription/*`, `/api/admin/mosques*`, `/api/admin/users*` hanya dapat diakses oleh `Admin Sistem`; token pengurus lain mendapat `403 Forbidden`. Menghapus masjid di UI memerlukan konfirmasi eksplisit karena seluruh transaksi, periode laporan, dan akun pengurusnya ikut terhapus.

## Konten Portal Publik: Banner, Galeri Foto, & QRIS

- **Siapa yang dapat mengelola:** **Ketua DKM** (untuk masjidnya sendiri, lewat `/pengurus/konten` di subdomain masjid) dan **Admin Sistem** (untuk masjid mana pun yang bukan tenant demo, lewat `/pengurus/konten` di host pusat dengan dropdown pilih masjid). **Bendahara DKM tidak memiliki akses** ke menu/endpoint konten (UI mengalihkan ke `/pengurus`, API membalas `403`). Tenant demo selalu baca-saja: konten contoh (2 banner, 1 foto sampul, 1 QRIS contoh tidak dapat dipindai) ditampilkan di portal dan panel demo tanpa tombol tambah/ubah/hapus.
- **Banner pengumuman:** Carousel di bagian atas semua halaman portal publik (di bawah header). Setiap banner berisi gambar, judul, subjudul opsional, tautan opsional (`/halaman` internal atau `https://…`), status aktif/nonaktif, dan urutan otomatis. Banner nonaktif tidak pernah dikirim ke endpoint publik. Cocok untuk informasi kegiatan Ramadan, ucapan Idul Fitri, dan pengumuman lain.
- **Galeri & foto sampul masjid:** Ketua DKM/Admin Sistem dapat mengunggah hingga 24 foto per masjid dengan keterangan. Satu foto ditandai **sampul** dan dipakai sebagai gambar utama (hero) di Beranda serta halaman Tentang Masjid, menggantikan gambar bawaan; semua foto tampil di bagian **Galeri Masjid** pada halaman `/tentang` dengan penampil lightbox. Bila belum ada foto, portal memakai `/images/hero-mosque.jpg`.
- **QRIS sedekah/infak:** Pengurus mengunggah gambar QRIS resmi dari bank/e-wallet masjid beserta nama merchant. Bagian **Sedekah & Infak via QRIS** tampil di Beranda publik (tidak tampil bila QRIS belum diaktifkan). Jamaah memindai QRIS dengan aplikasi pembayaran apa pun lalu mengisi formulir konfirmasi (tujuan Sedekah/Infak, nominal, nama & catatan opsional). Konfirmasi **hanya membuat baris `QrisDonation` berstatus `pending`** (belum ada transaksi pemasukan); Bendahara DKM memeriksa mutasi rekening/notifikasi QRIS lalu menekan **Verifikasi** di menu **Donasi QRIS** (`/pengurus/donasi`) untuk membuat transaksi pemasukan `pending` (`PUB-YYYYMMDD-NN`, kategori `Sedekah`/`Infak Harian`) yang masuk antrean Ketua DKM, atau **Tolak** untuk menandai konfirmasi tidak valid tanpa membuat transaksi. Setelah Ketua DKM menyetujui & mempublikasikannya, transaksi tampil di laporan publik dan konfirmasi ditandai **Dipublikasikan**. Status konfirmasi: `pending` → `verified` (transaksi menunggu Ketua) → `published`, atau `rejected`.
- **Batas & privasi donasi QRIS:** Nama donatur dan catatan hanya disimpan untuk verifikasi pengurus (terlihat di panel Bendahara DKM, Ketua DKM, dan Admin Sistem), **tidak pernah dikembalikan oleh API publik**; transaksi publik hanya memuat keterangan umum `Infak QRIS`/`Sedekah QRIS`, kategori, nominal, dan catatan publik. Tenant demo tidak menerima donasi (`403`).
- **Batasan teknis QRIS:** Integrasi ini **belum terhubung ke payment gateway / rekonsiliasi otomatis bank**. Status pembayaran diverifikasi manual oleh Bendahara DKM berdasarkan mutasi rekening/notifikasi QRIS masjid, lalu transaksi pemasukannya disetujui & dipublikasikan oleh Ketua DKM. Untuk rekonsiliasi otomatis diperlukan kredensial penyedia payment gateway (mis. Midtrans/Xendit/QRIS acquirer) yang belum tersedia.
- **Penyimpanan media:** File disimpan di disk lokal (`Media:RootPath`; default `backend/Amanira.Api/App_Data/media` saat development, `/data/media` di Docker) dan disajikan melalui `/api/media/{mosqueId}/{fileName}` agar tetap satu origin dengan portal (kompatibel CSP `img-src 'self'`). Batas ukuran 5 MB per gambar, format JPG/PNG/WEBP divalidasi dari magic bytes. Di production folder ini berada di volume Docker bernama `amanira-prod-media` sehingga persisten saat container dibuat ulang; **volume media perlu ikut dicadangkan terpisah** dari backup database (mis. `docker run --rm -v amanira-prod-media:/data -v ... busybox tar ...`).

## Model Publikasi & Privasi

- Portal publik **hanya** menampilkan transaksi berstatus `published`; transaksi `pending` tidak pernah dikembalikan oleh endpoint publik.
- Respons publik hanya memuat: referensi, tanggal, keterangan, kategori, jenis, nominal, catatan publik (opsional), dan waktu publikasi. **Data pribadi donatur, catatan internal, nomor rekening, dan dokumen bukti tidak pernah diekspos** oleh API publik. Konfirmasi QRIS publik hanya mengembalikan referensi konfirmasi, referensi transaksi (`null` sampai Bendahara DKM memverifikasi), nominal, tujuan, status, dan pesan verifikasi — tanpa nama/catatan donatur.
- Data kontak pada **order langganan** (nama/email/WhatsApp narahubung, alamat masjid, catatan) hanya dapat dibaca oleh Admin Sistem melalui endpoint terautentikasi; tidak pernah dikembalikan oleh endpoint publik `/api/subscription/*` maupun portal masjid.
- Transaksi baru dari panel pengurus masuk antrean `pending` dengan referensi dibuat otomatis (`PUB-YYYYMMDD-NN`). Hanya **Bendahara DKM** yang dapat mencatat transaksi, dan hanya **Ketua DKM** yang dapat menyetujui & mempublikasikannya. Setelah Ketua DKM menekan **Setujui & Publikasikan**, transaksi langsung tampil di Beranda, Riwayat Transaksi, dan laporan. Laporan yang dihasilkan memuat nama dan peran penyetuju (`Ketua DKM`).
- Total saldo, pemasukan/pengeluaran bulanan, rincian kategori, dan laporan **dihitung di backend** dari transaksi terpublikasi ditambah saldo awal periode (`ReportPeriod`) yang tersimpan di database.
- Validasi input transaksi: tanggal tidak boleh di masa depan (zona waktu WIB), kategori harus sesuai jenis (Pemasukan/Pengeluaran), dan nominal harus lebih dari nol.
- Jika transaksi dicatat pada bulan yang belum memiliki periode laporan, backend otomatis membuat periode bulanan baru dengan saldo awal = saldo akhir periode sebelumnya.
- Data tenant demo (`demo.amanira.id`) adalah data ilustratif; portal demo selalu menampilkan label **Data Ilustratif** dan tidak boleh dianggap sebagai laporan keuangan masjid nyata.

## Konfigurasi & Catatan Pengembangan

- **Koneksi database, JWT, CORS, dan langganan** diatur di `backend/Amanira.Api/appsettings.json` dan `appsettings.Development.json`. Di Production, koneksi, JWT, seed, dan `Subscription__*` diatur lewat environment variable pada `docker-compose.prod.yml` (lihat bagian berikut).
  - `Jwt:Key` yang ada di repo adalah kunci pengembangan: backend **menolak start di Production** bila `Jwt__Key` masih kunci tersebut atau kurang dari 32 karakter.
  - Backend **menolak start di Production** bila `Subscription__BankName`, `Subscription__BankAccountNumber`, `Subscription__BankAccountHolder`, `Subscription__ContactEmail`, atau `Subscription__ContactWhatsApp` kosong/placeholder (`1234567890`, `6281234567890`). `Subscription__ContactWhatsApp` boleh ditulis lokal (`0858…`) atau internasional (`628…`) — backend menormalkannya ke format `wa.me`.
  - `Subscription:DemoMosqueSlug` (default `demo`) dan `Subscription:GraceDays` (default `7`, dibatasi 1–30) opsional.
  - `Cors:Origins` tidak diperlukan pada deployment satu origin (frontend & API dilayani domain yang sama), sehingga frontend memakai `VITE_API_BASE_URL` default (`/api`).
- **Mengunduh laporan**: tombol "Unduh Laporan" (desktop & mobile) membuat file **PDF** A4 bernama `<nomor dokumen>.pdf` (mis. `LAP-2026-12-PUB.pdf`) langsung di browser memakai `jsPDF` + `jspdf-autotable` (`src/lib/reportPdf.ts`, dimuat dinamis agar bundel awal tetap ringan), lalu menampilkan notifikasi. Isi PDF mengikuti laporan di layar: kop "Dokumen Publikasi Resmi", status "Disetujui Pengurus", empat kartu saldo, tabel Pemasukan/Pengeluaran per Kategori, tabel arus kas (baris periode aktif disorot), nama penyetuju, nomor dokumen, tanggal publikasi, dan nomor halaman.
- **Konten contoh & upload**: Seeder Development menambahkan konten contoh ke masjid demo dan 3 masjid dev (2 banner, 1 foto sampul, 1 QRIS contoh `/images/sample-qris.png` yang hanya ilustratif). Seeder Production hanya menambahkan konten contoh ke tenant demo; masjid pelanggan mulai tanpa banner/foto/QRIS dan mengunggah sendiri lewat **Konten Portal**. Folder upload development `backend/Amanira.Api/App_Data/media/` di-ignore git dan tidak disalin ke image Docker (`.dockerignore`); production memakai volume terpisah.
- **Reset data contoh**: hentikan backend, lalu jalankan:
  ```bash
  docker compose down -v
  docker compose up -d
  dotnet run --project backend/Amanira.Api
  ```
  Volume database akan dibuat ulang dan seeder berjalan kembali (termasuk paket langganan dan tenant demo; akun/order langganan ikut terhapus).
- **Build produksi frontend**: `cd frontend && npm run build` (hasil di `frontend/dist`). Untuk backend: `dotnet publish backend/Amanira.Api -c Release`. Jika frontend dan API dilayani dari origin yang sama, arahkan proxy/reverse proxy `/api` ke backend dan fallback SPA ke `index.html`.
- **Skala layar desktop besar**: token layout di `frontend/tailwind.config.js` (ukuran font, spacing, radius, lebar kontainer `maxWidth.page: '75rem'`) menggunakan satuan `rem`, dan `frontend/src/index.css` menaikkan `font-size` akar `html` pada layar lebar — `17px` (≥ 1536px), `18px` (≥ 1680px), `19px` (≥ 1800px), `20px` (≥ 1920px), `22px` (≥ 2400px). Dengan begitu tipografi, jarak, dan kontainer ikut membesar proporsional di monitor 1920px ke atas tanpa mengubah layout dasar 1440px/mobile (tetap 16px).
- **Alur persetujuan, edit, & penghapusan**: backend menegakkan pemisahan peran (`[Authorize(Roles = ...)]`), bukan hanya UI — Bendahara DKM tidak dapat memanggil endpoint persetujuan dan Ketua DKM tidak dapat mencatat transaksi. Endpoint edit/delete masjid, pengguna, dan pengelolaan langganan hanya untuk `Admin Sistem`, lengkap dengan validasi, pengecekan duplikat, guard peran (akun sendiri tidak dapat diubah perannya, tidak dapat dihapus, dan masjid akun sendiri tidak dapat dihapus), serta perlindungan tenant demo. Penghapusan masjid mengandalkan cascade EF Core (`Transactions`, `ReportPeriods`, `Users`) dan dijaga agar Admin Sistem tidak menghapus masjid akunnya sendiri, masjid terakhir, atau tenant demo. UI menampilkan dialog konfirmasi berisi peringatan dampak sebelum menghapus, validasi inline pada modal, serta toast sukses/gagal.
- **Edit masjid & pengguna**: formulir Edit Masjid memakai ulang modal Tambah Masjid (tanpa kolom saldo awal) dan mempertahankan slug agar URL portal publik seperti `/tentang` tetap merujuk masjid yang sama; tanggal langganan tidak diubah dari formulir profil. Formulir Edit Pengguna mengosongkan kolom kata sandi secara default (placeholder "Biarkan kosong jika tidak diubah"); peran akun sendiri ditampilkan terkunci dengan penjelasan. Setelah Admin Sistem mengedit nama/email akunnya sendiri, `AuthContext` memperbarui data sesi di `localStorage` (`amanira.auth`).
- **Header Panel Pengurus bersama**: komponen `AdminShell` dipakai oleh dasbor, Order Langganan, Kelola Masjid, dan Kelola Pengguna; navigasi desktop menampilkan menu sesuai peran, sedangkan di mobile menu ditampilkan sebagai deretan tab horizontal. Label menu dasbor menyesuaikan peran: **Catat Transaksi** (Bendahara DKM), **Persetujuan Publikasi** (Ketua DKM), **Ringkasan Publikasi** (Admin Sistem). `AdminShell` membungkus konten dengan `SubscriptionNotice` sehingga banner status langganan/lock screen tampil konsisten di semua halaman panel pengurus. `RequireAuth` melindungi seluruh rute `/pengurus/*`, dan `RequireSystemAdmin` membatasi rute khusus Admin Sistem.
- **Melihat langsung perubahan backend**: hentikan proses `dotnet run` lalu jalankan ulang (kode dikompilasi ulang otomatis oleh `dotnet run`).
- **Seeder di Production**: `Seed__DemoData=true` ditolak di Production. Pada database kosong, Production membuat 8 kategori dasar, paket langganan, **tenant demo publik** (`demo`, data ilustratif + 18 transaksi contoh termasuk 2 `pending`, periode laporan, dan akun tanpa kata sandi yang diketahui), satu Admin Sistem dari `Seed__Admin__*`, dan satu masjid pertama dari `Seed__Mosque__*` (dengan `ReportPeriod` bulanan/tahunan dan **uji coba 14 hari**); masjid pertama tidak memiliki transaksi contoh. Jika database sudah memiliki Admin Sistem, seed awal dilewati (idempoten; tenant demo dan paket tetap dipastikan ada bila belum), sehingga `SEED_*` sebaiknya dihapus dari `.env` setelah berhasil. Jika database kosong dan `SEED_*` belum lengkap, backend gagal start dengan pesan jelas alih-alih membuat kredensial default.

## Deploy Demo Gratis (Cloudflare Pages + MonsterASP.NET)

Untuk mencoba online **tanpa membeli domain/VPS dan tanpa kartu**, tersedia jalur deploy demo gratis memakai domain bawaan Cloudflare (`https://<project>.pages.dev`) dengan backend **MonsterASP.NET Free**:

- **Frontend** → Cloudflare Pages (root `frontend`, build `npm ci && npm run build`, output `dist`). Proxy `/api/*` dijalankan oleh Pages Function `frontend/functions/api/[[path]].js` ke `API_ORIGIN`, sehingga frontend tetap satu origin tanpa CORS.
- **Backend .NET** → **MonsterASP.NET Free** (Windows/IIS, ASP.NET Core 9 di-`dotnet publish` dari GitHub, subdomain permanen `https://<site>.runasp.net`, 256 MB RAM / 5 GB disk, region EU). Environment variable disimpan di panel **Scripting → Environment variables** dengan `TENANT__ENFORCE=false`, `MEDIA__ROOTPATH=App_Data\media`, plus `JWT__*`, `SUBSCRIPTION__*`, dan `SEED__*`.
- **Database** → **PostgreSQL MonsterASP Free** (PgBouncer transaction pooling, ±1 GB); connection string Npgsql ditempel ke `CONNECTIONSTRINGS__DEFAULT`.
- **Hasil** → portal multi-masjid gaya lokal (`/?mosque=<slug>`) dengan tenant demo baca-saja **Masjid Al-Amanah** sebagai tampilan awal, plus masjid awal dari `SEED__MOSQUE__*` dan Admin Sistem dari `SEED__ADMIN__*`.
- **Deploy** → di paket Free MonsterASP tidak ada auto-deploy: push ke `main`, lalu buka **Git deploy → Pull latest → Build & publish** (pilih `backend\Amanira.Api\Amanira.Api.csproj`). Cloudflare Pages men-deploy frontend otomatis.
- **HTTPS** → MonsterASP Free memerlukan **support ticket manual** untuk mengaktifkan Let's Encrypt. Sebelum aktif, `API_ORIGIN` di Cloudflare Pages memakai `http://<site>.runasp.net` (hanya untuk demo, karena segmen Cloudflare→origin belum terenkripsi); setelah sertifikat aktif, ganti ke `https://<site>.runasp.net` lalu **Retry deployment**.

**Catatan:** variabel environment di MonsterASP memakai `__` untuk nested key (mis. `CONNECTIONSTRINGS__DEFAULT`, `JWT__KEY`, `SEED__ADMIN__PASSWORD`, `TENANT__ENFORCE`); .NET membacanya sebagai `ConnectionStrings:Default`, `Jwt:Key`, dst. Anda dapat memakai nama huruf besar atau campuran; .NET tidak peka huruf besar/kecil. Gunakan path Windows `App_Data\media` (bukan `/data/media`).

**Batasan demo gratis:** tidak ada subdomain `<slug>.amanira.id`, halaman landing/langganan pusat tidak tampil, resource backend terbatas (256 MB RAM), region EU (latensi lebih tinggi dari Indonesia), paket Free tanpa backup harian, dan masjid awal hanya mendapat uji coba 14 hari. Media di `App_Data\media` bertahan saat rebuild/publish (sudah diuji), tetapi tetap tanpa backup otomatis. **Jangan pakai akun/kata sandi Development (`Amanira2026!`) atau data keuangan nyata di deployment publik.** Panduan langkah demi langkah (website MonsterASP → PostgreSQL → environment variable → Git deploy → HTTPS via tiket → Cloudflare Pages → verifikasi) ada di [`deploy/cloudflare-pages-monsterasp.md`](deploy/cloudflare-pages-monsterasp.md).

> **Mengapa bukan Back4app?** Back4app Containers free memberi URL sementara `https://<app>-<acak>.back4.app` yang **kedaluwarsa setelah ±60 menit**; URL permanen dan auto-deploy perlu paket berbayar. Panduan lama [`deploy/cloudflare-pages-back4app.md`](deploy/cloudflare-pages-back4app.md) disimpan sebagai referensi.
>
> Alternatif lain: [`deploy/cloudflare-pages-render.md`](deploy/cloudflare-pages-render.md) + `render.yaml` (Render kini meminta verifikasi kartu meskipun plan Free).

## Deploy ke VPS (Production)

Arsitektur production berupa **satu VPS Ubuntu 24.04** (minimal 2 GB RAM, 1–2 vCPU, 20–40 GB SSD; lokasi Jakarta/Singapura) dengan tiga container Docker Compose (`docker-compose.prod.yml`):

| Service | Isi | Port |
| --- | --- | --- |
| `db` | `postgres:16-alpine`, volume `amanira-prod-pgdata` | Tidak dipublikasikan; hanya di network `backend` (`internal: true`) |
| `api` | Image build dari `backend/Amanira.Api/Dockerfile` (.NET 9 Runtime); volume `amanira-prod-media` di `/data/media` untuk upload banner/foto/QRIS | `8080` internal (`expose`), healthcheck `/api/health` |
| `caddy` | Image build dari `deploy/caddy/Dockerfile` (frontend di-build dengan Node 22 lalu dilayani Caddy) | `80` & `443` publik; satu-satunya pintu masuk |

Caddy melayani satu blok situs untuk `amanira.id, *.amanira.id`: `/api/*` di-proxy ke `api:8080` dengan header `Host` asli (backend memakai ini untuk menentukan tenant), rute lain dilayani sebagai SPA (`try_files` → `/index.html`), plus header keamanan (HSTS, CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy) dan cache immutable untuk `/assets/*`.

> **Jangan pernah menyalin database pengembangan (`amanira` lokal) ke production.** Database pengembangan berisi 3 masjid demo, transaksi contoh, dan akun demo dengan kata sandi yang diketahui (`Amanira2026!`). Selain itu, database yang sudah memiliki Admin Sistem akan **melewati** seeding production, sehingga akun demo tersebut tidak akan diganti. Production harus dimulai dari **database kosong** agar seeding production berjalan.
>
> Tenant demo publik (`demo.amanira.id`) memang dibuat otomatis di database production sebagai produk contoh (data ilustratif, akun tanpa kata sandi yang diketahui, mode hanya lihat). Ini bukan data masjid nyata dan tidak dapat diubah/dihapus dari Admin Sistem. Jangan pernah mengaktifkan `SEED_DEMO_DATA` di production.

### 1. Siapkan VPS & firewall

```bash
# Di VPS Ubuntu 24.04 (sebagai user dengan sudo)
sudo apt update && sudo apt upgrade -y
# Install Docker Engine + Compose plugin sesuai dokumentasi resmi Docker (repo Docker, bukan paket snap)
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Hardening dasar yang disarankan: login SSH hanya dengan kunci (nonaktifkan `PasswordAuthentication`), `PermitRootLogin no`, `sudo apt install -y unattended-upgrades fail2ban` dan aktifkan, serta pantau log (`docker compose -f docker-compose.prod.yml logs -f`).

### 2. DNS & sertifikat TLS wildcard

1. Buat record DNS di Cloudflare (atau penyedia DNS lain):
   - `A @` → IP publik VPS
   - `A *` (wildcard, sekaligus mencakup `demo.amanira.id` dan subdomain masjid) → IP publik VPS
   - (opsional) `AAAA` bila VPS mendukung IPv6.
2. **Opsi A — Cloudflare Origin Certificate (gratis, dipakai compose ini):**
   - Cloudflare SSL/TLS mode **Full (strict)**, aktifkan proxy (awan oranye) untuk `@` dan `*`.
   - Buat Origin Certificate di dashboard Cloudflare yang mencakup `amanira.id` dan `*.amanira.id`, simpan file di VPS:
     `deploy/caddy/certs/origin.pem` dan `deploy/caddy/certs/origin.key` (folder `deploy/caddy/certs/` sudah di-ignore git). `caddy` me-mount folder tersebut read-only ke `/etc/caddy/certs`.
   - Catatan: Universal SSL gratis Cloudflare hanya mencakup satu level subdomain, dan Origin Certificate berlaku hingga 15 tahun; perpanjang sebelum kedaluwarsa.
3. **Opsi B — Let's Encrypt wildcard via DNS-01 (tanpa proxy Cloudflare):** build Caddy dengan modul DNS penyedia DNS Anda, aktifkan challenge DNS-01 untuk `tls`, dan arahkan record `A @` + `A *` langsung ke IP VPS.
4. Uji DNS setelah propagasi: `dig +short amanira.id` dan `dig +short al-ikhlas.amanira.id` harus mengembalikan IP yang benar.

### 3. Konfigurasi & menjalankan stack

```bash
cd /opt
sudo git clone <repo> amanira && cd amanira   # atau unggah/salin folder proyek ke /opt/amanira
cp .env.example .env
chmod 600 .env
# Isi .env:
#   POSTGRES_PASSWORD     -> openssl rand -hex 24
#   JWT_KEY               -> openssl rand -hex 32
#   SUBSCRIPTION_BANK_NAME, SUBSCRIPTION_BANK_ACCOUNT_NUMBER,
#   SUBSCRIPTION_BANK_ACCOUNT_HOLDER, SUBSCRIPTION_CONTACT_EMAIL,
#   SUBSCRIPTION_CONTACT_WHATSAPP  -> data resmi (wajib, bukan placeholder)
#   SUBSCRIPTION_GRACE_DAYS (opsional, default 7), SUBSCRIPTION_DEMO_SLUG (opsional, default demo)
#   SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD (min. 12 karakter)
#   SEED_MOSQUE_NAME, SEED_MOSQUE_AREA, SEED_MOSQUE_ADDRESS, SEED_MOSQUE_PHONE,
#   SEED_MOSQUE_EMAIL, SEED_MOSQUE_OPENING_BALANCE
nano .env
mkdir -p deploy/caddy/certs && chmod 700 deploy/caddy/certs
# salin origin.pem & origin.key ke deploy/caddy/certs/ (chmod 600 origin.key)

docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
curl -fsS https://amanira.id/api/health
docker compose -f docker-compose.prod.yml logs api --tail 50   # pastikan seeding berhasil / tertulis jelas
```

Catatan penting:

- **Database harus kosong** (volume `amanira-prod-pgdata` baru) agar `SEED_*` dijalankan. Jika `.env` belum lengkap, container `api` akan berhenti dengan pesan error yang jelas (termasuk bila informasi rekening langganan masih kosong/placeholder).
- Setelah login Admin Sistem di `https://amanira.id/pengurus/login` berhasil dan data awal tampil, **hapus `SEED_ADMIN_PASSWORD` (dan sebaiknya seluruh `SEED_*`) dari `.env`**, lalu buat ulang container API agar environment-nya tidak lagi memuat rahasia seed. **Jangan menghapus `SUBSCRIPTION_*`** karena API membutuhkannya saat runtime untuk menampilkan instruksi pembayaran dan validasi order:
  ```bash
  docker compose -f docker-compose.prod.yml up -d --force-recreate api
  ```
  Menjalankan ulang dengan seed yang sudah ada tetap idempoten (tidak menimpa akun/masjid); menghapus `SEED_*` mencegah kredensial seed tersimpan di metadata container.
- **Masjid pertama Production mendapat uji coba 14 hari.** Setelah itu panel pengurusnya terkunci hingga Admin Sistem memperpanjang/mengaktifkan langganan lewat **Kelola Masjid** (`Perpanjang`) atau memproses order langganan di **Order Langganan**. Portal publik masjid tetap online meski panel terkunci.
- **Order langganan dari formulir publik** masuk ke menu **Order Langganan** (`https://amanira.id/pengurus/langganan`) sebagai `pending`. Admin Sistem menghubungi narahubung, memverifikasi transfer ke rekening resmi, mengubah status ke `paid`/`contacted` dan mencatat catatan admin, lalu menekan **Aktifkan** untuk membuat/memperpanjang masjid. Aktivasi order baru membuat akun pengurus (Bendahara DKM & Ketua DKM) melalui menu **Kelola Pengguna**.
- Untuk reset total database production (menghapus semua data!): `docker compose -f docker-compose.prod.yml down` lalu hapus volume `amanira-prod-pgdata` secara eksplisit, dan siapkan backup terlebih dahulu.
- Update aplikasi: `git pull` (atau salin kode baru), lalu `docker compose -f docker-compose.prod.yml up -d --build`. Migrasi EF Core (termasuk `AddSubscriptions`, `AddPortalContent`) diterapkan otomatis saat API start. Bila kode API/PDF berubah dan image belum di-build ulang, jalankan `docker compose -f docker-compose.prod.yml build` diikuti `up -d`.
- File `deploy/backup/*.sh` membutuhkan bit executable di Linux/VPS: `chmod +x deploy/backup/*.sh` (Windows/git tidak selalu menyimpan bit ini).

### 4. Aturan host & login production

- `https://amanira.id` (dan `www.amanira.id`) → halaman utama & langganan, direktori masjid, formulir order, dan login **Admin Sistem** (`https://amanira.id/pengurus/login`). Hanya akun `Admin Sistem` yang bisa login di sini; rute `/transaksi`, `/tentang`, dst. di host pusat dialihkan ke halaman utama.
- `https://<slug>.amanira.id` → portal publik masjid tersebut (`Data Terpublikasi`) + halaman `/pengurus/login` untuk **Bendahara DKM** dan **Ketua DKM** masjid itu. Akun Admin Sistem / masjid lain ditolak `403` dengan panduan. Rute kelola masjid/pengguna/langganan dialihkan ke `/pengurus`.
- `https://demo.amanira.id` → portal publik demo + tombol/tautan `/pengurus/demo-login?role=bendahara|ketua` untuk mencoba panel sebagai Bendahara DKM atau Ketua DKM (mode hanya lihat). Halaman utama juga menautkan tombol demo ke subdomain ini.
- **Langganan berakhir** → API mengunci panel pengurus (`403`) dan UI menampilkan **Panel Dikunci**; portal publik di subdomain masjid tetap dapat diakses jamaah. Setelah diperpanjang Admin Sistem, panel terbuka kembali.
- JWT berlaku `JWT_EXPIRES_MINUTES` (default 480 menit). Mengganti peran/masjid atau menghapus akun langsung berlaku pada permintaan berikutnya karena klaim dimuat ulang dari database.
- Pembatasan laju: login `10`/menit/IP, login demo `20`/menit/IP, order langganan `6`/10 menit/IP, konfirmasi donasi QRIS `8`/10 menit/IP; di belakang proxy, IP klien diambil dari `X-Forwarded-For` yang dipercaya hanya dari network internal (Caddy).

### 5. Backup, enkripsi, & uji restore

Skrip tersedia di `deploy/backup/`:

- `backup-db.sh` — `pg_dump --format=custom` dari container `db` dialirkan langsung ke enkripsi `age` (tidak ada dump plaintext di disk), disimpan di `BACKUP_DIR` (default `/var/backups/amanira`, `chmod 700`, file `600`), disalin ke object storage private (Cloudflare R2 / Backblaze B2 / S3) lewat `rclone`, diverifikasi keberadaannya, lalu memangkas backup lebih lama dari `BACKUP_RETENTION_DAYS` (minimal 7, default 30) baik lokal maupun remote.
- `verify-restore.sh` — **restore drill**: mendekripsi backup dengan private key `age`, me-restore ke container PostgreSQL sementara (tidak menyentuh DB production), lalu memverifikasi ada masjid & Admin Sistem serta menampilkan jumlah baris.
- `backup.env.example` — contoh konfigurasi `/etc/amanira/backup.env`.

Langkah setup di VPS:

```bash
# 1. Pasang tools
sudo apt install -y age rclone

# 2. Buat pasangan kunci age; simpan PRIVATE KEY di luar VPS (offline/password manager) sebagai cadangan darurat
age-keygen -o ~/amanira-age-key.txt     # catat public key age1... -> AGE_RECIPIENT
chmod 600 ~/amanira-age-key.txt

# 3. Konfigurasi rclone ke bucket private (rclone config) -> remote mis. r2:amanira-backups
#    lalu uji: rclone lsd r2:amanira-backups

# 4. Konfigurasi backup
sudo mkdir -p /etc/amanira /var/backups/amanira
sudo cp deploy/backup/backup.env.example /etc/amanira/backup.env
sudo chmod 600 /etc/amanira/backup.env
sudo nano /etc/amanira/backup.env   # isi AGE_RECIPIENT, RCLONE_REMOTE, APP_DIR, dst.
chmod +x deploy/backup/*.sh

# 5. Uji manual sekali
sudo bash deploy/backup/backup-db.sh
sudo AGE_IDENTITY_FILE=$HOME/amanira-age-key.txt BACKUP_DIR=/var/backups/amanira bash deploy/backup/verify-restore.sh

# 6. Jadwalkan harian (cron 02:30 WIB = 19:30 UTC) untuk user yang punya akses docker & rclone config
sudo crontab -e
# 30 19 * * * BACKUP_ENV_FILE=/etc/amanira/backup.env /opt/amanira/deploy/backup/backup-db.sh >> /var/log/amanira-backup.log 2>&1
```

Simpan private key `age` dan kredensial `rclone` di tempat terpisah dari VPS/bucket (mis. password manager) agar backup tetap bisa dipulihkan saat VPS hilang. Lakukan **restore drill berkala** (mis. bulanan) dengan `verify-restore.sh`, dan uji juga pemulihan penuh ke VPS baru: jalankan stack dengan volume kosong, hentikan `api`, restore file `.dump.age` ke database `amanira` melalui container sementara/`pg_restore` (atau `age -d -i key | docker compose ... exec -T db pg_restore ...`), lalu nyalakan `api` (seeder otomatis melewati karena Admin Sistem sudah ada). Backup production juga memuat data order langganan (kontak masjid/narahubung), status langganan, dan tenant demo. **Backup database tidak memuat file upload media** (gambar banner, galeri, QRIS) yang tersimpan di volume Docker `amanira-prod-media`; cadangkan volume tersebut terpisah secara berkala agar gambar yang dirujuk database tidak hilang.

### 6. Batasan keamanan yang perlu diketahui sebelum data nyata

- Pembayaran langganan masih **transfer manual + verifikasi Admin Sistem**; tidak ada payment gateway, rekonsiliasi otomatis, atau invoice/e-faktur. Pastikan rekening dan kontak yang dipasang di `SUBSCRIPTION_*` adalah rekening resmi.
- **QRIS sedekah/infak** juga belum terhubung payment gateway: jamaah memindai QRIS statis masjid lalu mengonfirmasi manual di portal; Ketua DKM wajib memeriksa mutasi pembayaran sebelum menyetujui transaksi pemasukan terkait. Konfirmasi palsu dapat muncul sebagai transaksi `pending` sampai diverifikasi pengurus.
- **Upload media** disimpan di disk lokal (volume `amanira-prod-media`) dan disajikan publik apa adanya; gambar divalidasi sebagai JPG/PNG/WEBP maks. 5 MB. Pastikan volume dicadangkan dan ruang disk VPS dipantau. Admin Sistem/Ketua DKM hanya dapat mengubah konten masjid yang diizinkan; tenant demo dilindungi.
- Belum ada fitur ganti/reset kata sandi mandiri atau UI manajemen sesi; Admin Sistem dapat mengatur ulang kata sandi pengurus lewat **Kelola Pengguna** (isi kolom kata sandi baru). Akun demo tidak memiliki kata sandi yang dapat dipakai login biasa.
- Belum ada audit log perubahan data admin. Backup harian adalah jaring pemulihan; pertimbangkan menambah log eksternal jika diperlukan.
- Menghapus masjid menghapus permanen seluruh transaksi, periode laporan, dan akun pengurusnya (cascade). UI meminta konfirmasi eksplisit; pastikan backup terbaru tersedia.
- JWT bersifat stateless dengan masa berlaku `JWT_EXPIRES_MINUTES`; perubahan peran/masjid/penghapusan akun langsung berlaku, tetapi token yang dicuri tetap sah hingga kedaluwarsa kecuali `JWT_KEY` dirotasi (rotasi = semua pengguna harus login ulang).
- Frontend memuat font & ikon dari Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`); CSP di Caddy mengizinkan kedua host tersebut.
- `deploy/caddy/certs/` tidak boleh di-commit; `backup.env` dan private key `age` tidak boleh disimpan di repo atau di dalam folder proyek VPS.

## Referensi Desain

Token desain (warna, tipografi, radius, spasi) diterjemahkan dari layar Stitch ke `frontend/tailwind.config.js` dan `frontend/src/index.css`:

- **Warna utama**: hijau tua `#102B27` (primary), hijau sekunder `#24483D`, aksen emas `#D5B77A` (tertiary), latar krem `#F5F2EA` (surface).
- **Font**: Plus Jakarta Sans untuk judul/display, Inter untuk teks isi, Material Symbols Outlined untuk ikon.
- **Breakpoint**: layout mobile (< 1024px) memakai bottom navigation, kartu ringkas, dan bottom sheet; layout desktop (≥ 1024px) memakai navigasi atas, tabel, dan modal terpusat.
