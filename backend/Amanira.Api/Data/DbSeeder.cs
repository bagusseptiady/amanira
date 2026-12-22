using System.Globalization;
using System.Text.RegularExpressions;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Data;

public static class DbSeeder
{
    public const string DemoPassword = "Amanira2026!";

    private static readonly Regex EmailPattern = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

    private sealed class TxDef
    {
        public DateOnly Date { get; init; }
        public string Desc { get; init; } = "";
        public string Cat { get; init; } = "";
        public string Type { get; init; } = "";
        public decimal Amount { get; init; }
        public string? Note { get; init; }
        public string? Ref { get; init; }
        public string Status { get; init; } = TxStatuses.Published;
    }

    private static readonly string[] MonthNames =
    {
        "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    };

    private static readonly HashSet<string> IncomeCats = new()
    {
        "Infak Jumat", "Infak Harian", "Sedekah", "Donasi Pembangunan"
    };

    private static readonly Dictionary<string, int> CategoryDay = new()
    {
        ["Infak Jumat"] = 12,
        ["Infak Harian"] = 20,
        ["Sedekah"] = 15,
        ["Donasi Pembangunan"] = 22,
        ["Operasional"] = 8,
        ["Listrik dan Air"] = 10,
        ["Kebersihan"] = 17,
        ["Kegiatan Keagamaan"] = 24
    };

    private static readonly (string Slug, string Name, string Email)[] KetuaSeed =
    {
        ("al-ikhlas", "KH. Ahmad Fauzi, Lc.", "ketua@masjidalikhlas-tebet.id"),
        ("al-falah", "Drs. H. Abdul Rahman, M.Pd.", "ketua@masjidalfalah-menteng.id"),
        ("baitul-hikmah", "Ir. H. Bambang Prasetyo", "ketua@masjidbaitulhikmah-kemang.id")
    };

    private static readonly (string Name, string Type, int Sort)[] CategorySeed =
    {
        ("Infak Jumat", TxTypes.Income, 1),
        ("Infak Harian", TxTypes.Income, 2),
        ("Sedekah", TxTypes.Income, 3),
        ("Donasi Pembangunan", TxTypes.Income, 4),
        ("Operasional", TxTypes.Expense, 5),
        ("Listrik dan Air", TxTypes.Expense, 6),
        ("Kebersihan", TxTypes.Expense, 7),
        ("Kegiatan Keagamaan", TxTypes.Expense, 8)
    };

    /// <summary>
    /// Applies EF Core migrations and seeds the database.
    /// In Development (or explicit Seed:DemoData=true outside Production) demo mosques, transactions
    /// and known-password demo accounts are seeded for local development.
    /// Outside Development the demo dataset is never seeded: only base categories plus the initial
    /// Admin Sistem &amp; first mosque from Seed__Admin__* / Seed__Mosque__* environment variables.
    /// </summary>
    public static async Task SeedAsync(AppDbContext db, ILogger logger, IConfiguration config, IHostEnvironment env)
    {
        await db.Database.MigrateAsync();
        await SyncQrisDonationStatusesAsync(db, logger);

        var seedDemo = config.GetValue<bool?>("Seed:DemoData") ?? env.IsDevelopment();
        if (env.IsProduction() && seedDemo)
        {
            throw new InvalidOperationException(
                "Seed:DemoData tidak boleh diaktifkan saat ASPNETCORE_ENVIRONMENT=Production. " +
                "Matikan Seed__DemoData dan gunakan Seed__Admin__* serta Seed__Mosque__* untuk data awal produksi.");
        }

        var subscriptionOptions = SubscriptionOptions.FromConfiguration(config, env.IsProduction());
        if (seedDemo)
        {
            await SeedDemoAsync(db, logger, subscriptionOptions);
            return;
        }

        await SeedProductionAsync(db, logger, config, subscriptionOptions);
    }

    /// <summary>
    /// Menyelaraskan data lama: sebelum alur "Bendahara verifikasi -> Ketua setujui", konfirmasi QRIS
    /// langsung membuat transaksi pending. Donasi yang sudah memiliki transaksi tertaut dianggap
    /// terverifikasi (atau dipublikasikan bila transaksinya sudah published), sehingga tidak dibuat
    /// transaksi ganda dan statusnya konsisten dengan alur baru.
    /// </summary>
    private static async Task SyncQrisDonationStatusesAsync(AppDbContext db, ILogger logger)
    {
        var rows = await db.QrisDonations.AsNoTracking()
            .Where(d => d.TransactionId != null && d.Status != QrisDonationStatuses.Rejected)
            .Select(d => new
            {
                d.Id,
                d.Status,
                TxStatus = d.Transaction != null ? d.Transaction.Status : null
            })
            .ToListAsync();

        var changed = 0;
        foreach (var row in rows)
        {
            var desired = row.TxStatus == TxStatuses.Published
                ? QrisDonationStatuses.Published
                : QrisDonationStatuses.Verified;
            if (row.Status == desired) continue;

            var entity = await db.QrisDonations.FirstOrDefaultAsync(d => d.Id == row.Id);
            if (entity == null) continue;
            entity.Status = desired;
            entity.VerifiedAt ??= DateTime.UtcNow;
            changed++;
        }

        if (changed > 0)
        {
            await db.SaveChangesAsync();
            logger.LogInformation("Menyelaraskan {Count} status donasi QRIS dengan transaksi tertaut.", changed);
        }
    }

    private static async Task SeedDemoAsync(AppDbContext db, ILogger logger, SubscriptionOptions subOptions)
    {
        var catByName = await EnsureCategoriesAsync(db, logger);
        await EnsureSubscriptionPlansAsync(db, logger);

        if (await db.Mosques.AnyAsync())
        {
            await EnsureDemoSystemAdminAsync(db, logger);
            await EnsureDemoKetuaAccountsAsync(db, logger);
            await EnsurePublicDemoTenantAsync(db, logger, subOptions);
            await EnsureDevLegacySubscriptionsAsync(db, logger);
            await EnsurePortalContentSeedAsync(db, logger, seedDevMosques: true);
            logger.LogInformation("Database already seeded.");
            return;
        }

        logger.LogInformation("Seeding AMANIRA demo database...");

        // ---- Mosques ----
        var alIkhlas = new Mosque
        {
            Slug = "al-ikhlas",
            Name = "Masjid Al-Ikhlas",
            Area = "Tebet, Jakarta Selatan",
            Address = "Jl. Tebet Barat Dalam Raya No. 18, Tebet, Jakarta Selatan 12810",
            Phone = "(021) 8370-4120",
            Email = "sekretariat@masjidalikhlas-tebet.id",
            Description = "Masjid Al-Ikhlas adalah pusat ibadah, pendidikan Al-Qur'an, dan kegiatan sosial kemasyarakatan di lingkungan Tebet. Seluruh pengelolaan infak, sedekah, dan dana operasional masjid dipublikasikan secara berkala agar jamaah dapat memantau amanah bersama.",
            TransparencyStatement = "Pengurus Masjid Al-Ikhlas berkomitmen mengelola seluruh dana infak, sedekah, donasi, dan kas masjid secara amanah sesuai prinsip syariah dan ketentuan organisasi. Setiap transaksi yang telah diperiksa dan disetujui pengurus dipublikasikan pada portal ini agar dapat dipantau oleh seluruh jamaah.\n\nKami tidak pernah mempublikasikan data pribadi donatur, nomor rekening, catatan internal pengurus, maupun dokumen bukti transaksi. Informasi yang tersedia untuk publik terbatas pada keterangan umum, kategori, jenis, nominal, dan catatan publik yang telah disetujui.",
            PrivacyNote = "Demi menjaga amanah dan privasi jamaah, portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            OfficeHours = "Senin – Jumat, 08.00 – 16.00 WIB",
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = "Arsip tersedia sejak 2025",
            InstagramLabel = "Instagram · @masjidalikhlas.tebet",
            InstagramUrl = "https://instagram.com/masjidalikhlas.tebet",
            YoutubeLabel = "YouTube · Masjid Al-Ikhlas Official",
            YoutubeUrl = "https://youtube.com/@masjidalikhlasofficial",
            ImageUrl = "/images/hero-mosque.jpg"
        };

        var alFalah = new Mosque
        {
            Slug = "al-falah",
            Name = "Masjid Al-Falah",
            Area = "Menteng, Jakarta Pusat",
            Address = "Jl. Menteng Raya No. 42, Menteng, Jakarta Pusat 10340",
            Phone = "(021) 3140-2288",
            Email = "sekretariat@masjidalfalah-menteng.id",
            Description = "Masjid Al-Falah adalah masjid kawasan di Menteng yang melayani ibadah harian, kajian rutin ba'da Zuhur, serta program pendidikan Al-Qur'an untuk anak dan remaja. Pengurus membuka laporan keuangan masjid untuk dipantau jamaah.",
            TransparencyStatement = "Pengurus Masjid Al-Falah berkomitmen mengelola seluruh dana umat secara amanah dan transparan. Laporan keuangan yang telah disetujui pengurus dipublikasikan secara berkala melalui portal AMANIRA agar dapat dipantau seluruh jamaah.\n\nPortal publik tidak menampilkan identitas donatur, nomor rekening, catatan internal, maupun dokumen bukti transaksi. Informasi yang ditampilkan terbatas pada keterangan umum, kategori, jenis, nominal, dan catatan publik yang telah disetujui.",
            PrivacyNote = "Portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            OfficeHours = "Senin – Sabtu, 08.00 – 17.00 WIB",
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = "Arsip tersedia sejak 2025",
            InstagramLabel = "Instagram · @masjidalfalah.menteng",
            InstagramUrl = "https://instagram.com/masjidalfalah.menteng",
            YoutubeLabel = "YouTube · Masjid Al-Falah Menteng",
            YoutubeUrl = "https://youtube.com/@masjidalfalahmenteng",
            ImageUrl = "/images/hero-mosque.jpg"
        };

        var baitulHikmah = new Mosque
        {
            Slug = "baitul-hikmah",
            Name = "Masjid Baitul Hikmah",
            Area = "Kemang, Jakarta Selatan",
            Address = "Jl. Kemang Selatan No. 27, Kemang, Jakarta Selatan 12730",
            Phone = "(021) 7190-3355",
            Email = "sekretariat@masjidbaitulhikmah-kemang.id",
            Description = "Masjid Baitul Hikmah adalah masjid lingkungan di Kemang yang aktif menyelenggarakan kajian keluarga, tahfiz anak, dan kegiatan sosial. Pengurus mempublikasikan ringkasan keuangan bulanan agar pengelolaan dana masjid dapat dipantau jamaah.",
            TransparencyStatement = "Pengurus Masjid Baitul Hikmah berkomitmen mengelola dana infak, sedekah, dan donasi secara amanah sesuai prinsip syariah. Transaksi yang telah diperiksa dan disetujui pengurus dipublikasikan melalui portal AMANIRA agar dapat dipantau bersama.\n\nPortal publik tidak menampilkan data pribadi donatur, nomor rekening, catatan internal, maupun dokumen bukti transaksi. Informasi publik terbatas pada keterangan umum, kategori, jenis, nominal, dan catatan publik yang telah disetujui.",
            PrivacyNote = "Portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            OfficeHours = "Senin – Jumat, 08.30 – 16.30 WIB",
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = "Arsip tersedia sejak 2025",
            InstagramLabel = "Instagram · @masjidbaitulhikmah.kemang",
            InstagramUrl = "https://instagram.com/masjidbaitulhikmah.kemang",
            YoutubeLabel = "YouTube · Masjid Baitul Hikmah Kemang",
            YoutubeUrl = "https://youtube.com/@masjidbaitulhikmahkemang",
            ImageUrl = "/images/hero-mosque.jpg"
        };

        // Regular development mosques are kept active for the local demo environment.
        var devActiveUntil = DateTime.UtcNow.AddYears(2);
        alIkhlas.SubscriptionEndsAt = devActiveUntil;
        alFalah.SubscriptionEndsAt = devActiveUntil;
        baitulHikmah.SubscriptionEndsAt = devActiveUntil;

        db.Mosques.AddRange(alIkhlas, alFalah, baitulHikmah);
        await db.SaveChangesAsync();

        // ---- Users ----
        var hasher = new PasswordHasher<User>();
        var users = new List<User>
        {
            NewUser(hasher, "H. Ahmad Fauzan, S.E.", "bendahara@masjidalikhlas-tebet.id", Roles.Bendahara, alIkhlas),
            NewUser(hasher, "Hj. Siti Rahmawati", "bendahara@masjidalfalah-menteng.id", Roles.Bendahara, alFalah),
            NewUser(hasher, "Muhammad Rizky Pratama", "bendahara@masjidbaitulhikmah-kemang.id", Roles.Bendahara, baitulHikmah),
            NewUser(hasher, "Admin AMANIRA", "admin@amanira.id", Roles.AdminSistem, alIkhlas),
            NewUser(hasher, KetuaSeed[0].Name, KetuaSeed[0].Email, Roles.Ketua, alIkhlas),
            NewUser(hasher, KetuaSeed[1].Name, KetuaSeed[1].Email, Roles.Ketua, alFalah),
            NewUser(hasher, KetuaSeed[2].Name, KetuaSeed[2].Email, Roles.Ketua, baitulHikmah)
        };
        db.Users.AddRange(users);
        await db.SaveChangesAsync();

        // ---- Masjid Al-Ikhlas: transactions ----
        var ikhlasTx = new List<TxDef>();

        // Published, Januari – Oktober 2026 (rekap bulanan per kategori)
        AddAggregateMonth(ikhlasTx, 2026, 1,
            ("Infak Jumat", 5_500_000m), ("Infak Harian", 2_400_000m), ("Sedekah", 1_500_000m), ("Donasi Pembangunan", 800_000m),
            ("Operasional", 8_700_000m), ("Listrik dan Air", 1_500_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 1_300_000m));
        AddAggregateMonth(ikhlasTx, 2026, 2,
            ("Infak Jumat", 4_900_000m), ("Infak Harian", 2_300_000m), ("Sedekah", 1_500_000m), ("Donasi Pembangunan", 700_000m),
            ("Operasional", 5_600_000m), ("Listrik dan Air", 1_400_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 2_000_000m));
        AddAggregateMonth(ikhlasTx, 2026, 3,
            ("Infak Jumat", 5_400_000m), ("Infak Harian", 3_000_000m), ("Sedekah", 2_600_000m), ("Donasi Pembangunan", 800_000m),
            ("Operasional", 4_200_000m), ("Listrik dan Air", 1_400_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 7_000_000m));
        AddAggregateMonth(ikhlasTx, 2026, 4,
            ("Infak Jumat", 6_200_000m), ("Infak Harian", 2_700_000m), ("Sedekah", 2_200_000m), ("Donasi Pembangunan", 1_500_000m),
            ("Operasional", 12_800_000m), ("Listrik dan Air", 1_500_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 1_100_000m));
        AddAggregateMonth(ikhlasTx, 2026, 5,
            ("Infak Jumat", 6_000_000m), ("Infak Harian", 2_600_000m), ("Sedekah", 2_000_000m), ("Donasi Pembangunan", 2_800_000m),
            ("Operasional", 8_800_000m), ("Listrik dan Air", 1_600_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 1_300_000m));
        AddAggregateMonth(ikhlasTx, 2026, 6,
            ("Infak Jumat", 6_400_000m), ("Infak Harian", 2_800_000m), ("Sedekah", 2_400_000m), ("Donasi Pembangunan", 4_000_000m),
            ("Operasional", 5_500_000m), ("Listrik dan Air", 1_700_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 7_400_000m));
        AddAggregateMonth(ikhlasTx, 2026, 7,
            ("Infak Jumat", 5_300_000m), ("Infak Harian", 2_000_000m), ("Sedekah", 1_400_000m), ("Donasi Pembangunan", 1_100_000m),
            ("Operasional", 2_500_000m), ("Listrik dan Air", 1_600_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 1_200_000m));
        AddAggregateMonth(ikhlasTx, 2026, 8,
            ("Infak Jumat", 5_600_000m), ("Infak Harian", 2_300_000m), ("Sedekah", 1_600_000m), ("Donasi Pembangunan", 1_700_000m),
            ("Operasional", 2_200_000m), ("Listrik dan Air", 1_500_000m), ("Kebersihan", 700_000m), ("Kegiatan Keagamaan", 1_000_000m));
        AddAggregateMonth(ikhlasTx, 2026, 9,
            ("Infak Jumat", 5_900_000m), ("Infak Harian", 2_200_000m), ("Sedekah", 1_500_000m), ("Donasi Pembangunan", 900_000m),
            ("Operasional", 3_300_000m), ("Listrik dan Air", 1_600_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 1_000_000m));
        AddAggregateMonth(ikhlasTx, 2026, 10,
            ("Infak Jumat", 6_100_000m), ("Infak Harian", 2_400_000m), ("Sedekah", 1_600_000m), ("Donasi Pembangunan", 1_800_000m),
            ("Operasional", 2_300_000m), ("Listrik dan Air", 1_600_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 1_100_000m));

        // November 2026 (pemasukan 13.400.000; pengeluaran 6.300.000)
        Add(ikhlasTx, 2026, 11, 3, "Infak harian kotak masjid", "Infak Harian", 800_000m, "Rekapitulasi kotak infak harian pekan pertama November 2026.");
        Add(ikhlasTx, 2026, 11, 5, "Operasional & pemeliharaan masjid", "Operasional", 1_400_000m, "Honor petugas, bahan kebersihan, dan pemeliharaan ringan sarana masjid.");
        Add(ikhlasTx, 2026, 11, 6, "Infak Jumat pekan pertama", "Infak Jumat", 1_600_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-1 November 2026.");
        Add(ikhlasTx, 2026, 11, 8, "Sedekah jamaah", "Sedekah", 800_000m, "Sedekah umum jamaah untuk kegiatan sosial masjid.");
        Add(ikhlasTx, 2026, 11, 9, "Tagihan listrik PLN", "Listrik dan Air", 1_000_000m, "Pembayaran tagihan listrik bulanan ruang utama, aula, dan area wudhu.");
        Add(ikhlasTx, 2026, 11, 9, "Tagihan air PDAM", "Listrik dan Air", 700_000m, "Pembayaran tagihan air PDAM bulan November 2026.");
        Add(ikhlasTx, 2026, 11, 10, "Infak harian kotak masjid", "Infak Harian", 950_000m, "Rekapitulasi kotak infak harian pekan kedua November 2026.");
        Add(ikhlasTx, 2026, 11, 13, "Infak Jumat pekan kedua", "Infak Jumat", 1_700_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-2 November 2026.");
        Add(ikhlasTx, 2026, 11, 14, "Konsumsi kajian tafsir pekanan", "Kegiatan Keagamaan", 750_000m, "Konsumsi jamaah kajian tafsir ba'da Maghrib pekan kedua November.");
        Add(ikhlasTx, 2026, 11, 17, "Sedekah jamaah", "Sedekah", 1_200_000m, "Sedekah jamaah untuk santunan dan konsumsi kegiatan keagamaan.");
        Add(ikhlasTx, 2026, 11, 19, "Konsumsi kegiatan & rapat pengurus", "Operasional", 1_000_000m, "Konsumsi rapat pengurus dan kegiatan jamaah pertengahan November.");
        Add(ikhlasTx, 2026, 11, 20, "Infak Jumat pekan ketiga", "Infak Jumat", 1_650_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-3 November 2026.");
        Add(ikhlasTx, 2026, 11, 21, "Donasi perbaikan tempat wudhu", "Donasi Pembangunan", 1_900_000m, "Sumbangan jamaah untuk perbaikan keramik dan saluran air tempat wudhu.");
        Add(ikhlasTx, 2026, 11, 24, "Infak harian kotak masjid", "Infak Harian", 1_150_000m, "Rekapitulasi kotak infak harian pekan ke-4 November 2026.", "PUB-20261124-01");
        Add(ikhlasTx, 2026, 11, 25, "Petugas & perlengkapan kebersihan masjid", "Kebersihan", 800_000m, "Insentif petugas kebersihan dan pengadaan perlengkapan kebersihan.");
        Add(ikhlasTx, 2026, 11, 27, "Infak Jumat pekan keempat", "Infak Jumat", 1_650_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-4 November 2026.");
        Add(ikhlasTx, 2026, 11, 28, "Kajian tafsir pekanan", "Kegiatan Keagamaan", 650_000m, "Konsumsi jamaah dan operasional kajian ba'da Maghrib.", "PUB-20261128-05");

        // Desember 2026 (pemasukan 12.800.000; pengeluaran 5.200.000)
        Add(ikhlasTx, 2026, 12, 1, "Administrasi & materai bank", "Operasional", 300_000m, "Biaya administrasi bank dan materai untuk keperluan pengurus.");
        Add(ikhlasTx, 2026, 12, 1, "Infak Jumat setoran pekan keempat November", "Infak Jumat", 1_550_000m, "Setoran kotak infak Shalat Jumat pekan ke-4 November 2026 yang disetor awal Desember.");
        Add(ikhlasTx, 2026, 12, 1, "Cetak materi kajian tafsir", "Kegiatan Keagamaan", 250_000m, "Penggandaan materi kajian tafsir untuk jamaah.");
        Add(ikhlasTx, 2026, 12, 2, "Infak harian kotak masjid", "Infak Harian", 750_000m, "Rekapitulasi kotak infak harian pekan pertama Desember 2026.");
        Add(ikhlasTx, 2026, 12, 2, "Sedekah pembangunan aula", "Sedekah", 700_000m, "Sedekah jamaah yang diarahkan untuk penataan aula serbaguna masjid.");
        Add(ikhlasTx, 2026, 12, 2, "Transport penceramah kajian", "Kegiatan Keagamaan", 250_000m, "Transport penceramah kajian rutin pekan pertama Desember.");
        Add(ikhlasTx, 2026, 12, 3, "Infak harian jamaah Subuh", "Infak Harian", 950_000m, "Penghimpunan infak jamaah setelah Shalat Subuh berjamaah.");
        Add(ikhlasTx, 2026, 12, 3, "Tagihan air PDAM", "Listrik dan Air", 600_000m, "Pembayaran tagihan air PDAM untuk area wudhu dan toilet masjid.");
        Add(ikhlasTx, 2026, 12, 3, "Donasi perbaikan kanopi serambi", "Donasi Pembangunan", 1_400_000m, "Sumbangan terhimpun untuk perawatan kanopi serambi timur.", "PUB-20261203-02");
        Add(ikhlasTx, 2026, 12, 4, "Infak harian kotak masjid", "Infak Harian", 1_200_000m, "Rekapitulasi kotak infak harian pekan kedua Desember 2026.");
        Add(ikhlasTx, 2026, 12, 4, "Konsumsi rapat pengurus", "Operasional", 450_000m, "Konsumsi rapat evaluasi program dan keuangan pengurus DKM.");
        Add(ikhlasTx, 2026, 12, 4, "Pembayaran petugas kebersihan", "Kebersihan", 530_000m, "Insentif bulanan dua petugas kebersihan masjid.");
        Add(ikhlasTx, 2026, 12, 4, "Sedekah jamaah untuk santunan", "Sedekah", 650_000m, "Sedekah jamaah untuk paket santunan keluarga prasejahtera.");
        Add(ikhlasTx, 2026, 12, 5, "Infak Jumat pekan pertama", "Infak Jumat", 2_350_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-1 Desember 2026.", "PUB-20261205-01");
        Add(ikhlasTx, 2026, 12, 5, "Pembelian perlengkapan operasional masjid", "Operasional", 1_100_000m, "Pembelian lampu LED, kabel, dan perlengkapan kebersihan ruang utama.");
        Add(ikhlasTx, 2026, 12, 5, "Konsumsi kajian Ahad", "Kegiatan Keagamaan", 450_000m, "Konsumsi jamaah kajian Ahad pagi pekan pertama Desember.");
        Add(ikhlasTx, 2026, 12, 6, "Perlengkapan kebersihan masjid", "Kebersihan", 420_000m, "Pengadaan alat kebersihan area wudhu dan karpet ruang shalat.", "PUB-20261206-03");
        Add(ikhlasTx, 2026, 12, 8, "Sedekah jamaah", "Sedekah", 750_000m, "Sedekah umum jamaah untuk kegiatan kajian rutin pekanan.", "PUB-20261208-02");
        Add(ikhlasTx, 2026, 12, 10, "Operasional listrik", "Listrik dan Air", 850_000m, "Pembayaran tagihan listrik bulanan ruang utama masjid dan aula.", "PUB-20261210-04");
        Add(ikhlasTx, 2026, 12, 12, "Infak Jumat", "Infak Jumat", 2_500_000m, "Penerimaan kotak infak Shalat Jumat pekan ke-2 Desember 2026.", "PUB-20261212-01");

        // Pending (menunggu persetujuan pengurus) — tidak dihitung ke laporan publik
        Add(ikhlasTx, 2026, 12, 13, "Infak Kajian Ahad Subuh", "Sedekah", 1_350_000m, "Infak jamaah kajian Ahad Subuh untuk kegiatan keagamaan masjid.", status: TxStatuses.Pending);
        Add(ikhlasTx, 2026, 12, 12, "Pembelian air mineral jamaah", "Operasional", 240_000m, "Pembelian air mineral untuk kebutuhan jamaah saat kegiatan masjid.", status: TxStatuses.Pending);
        Add(ikhlasTx, 2026, 12, 12, "Donasi karpet ruang shalat", "Donasi Pembangunan", 3_000_000m, "Sumbangan jamaah untuk penggantian karpet ruang shalat utama.", status: TxStatuses.Pending);

        await InsertTransactionsAsync(db, alIkhlas.Id, users[0].Id, users[4].Id, ikhlasTx, catByName, isAlIkhlas: true);

        // ---- Masjid Al-Ikhlas: report periods ----
        var ikhlasOpenings = new (string Key, decimal Opening)[]
        {
            ("2026-01", 21_400_000m), ("2026-02", 19_200_000m), ("2026-03", 18_800_000m),
            ("2026-04", 17_100_000m), ("2026-05", 13_500_000m), ("2026-06", 14_300_000m),
            ("2026-07", 14_400_000m), ("2026-08", 18_100_000m), ("2026-09", 23_900_000m),
            ("2026-10", 27_700_000m), ("2026-11", 33_800_000m), ("2026-12", 40_900_000m)
        };
        var periods = new List<ReportPeriod>();
        foreach (var (key, opening) in ikhlasOpenings)
        {
            periods.Add(new ReportPeriod
            {
                MosqueId = alIkhlas.Id,
                Mode = ReportModes.Monthly,
                PeriodKey = key,
                OpeningBalance = opening,
                PublishedAt = PeriodPublishedAt(key),
                DocumentNumber = $"LAP-{key}-PUB"
            });
        }
        periods.Add(new ReportPeriod
        {
            MosqueId = alIkhlas.Id,
            Mode = ReportModes.Annual,
            PeriodKey = "2026",
            OpeningBalance = 21_400_000m,
            PublishedAt = Labels.WibToUtc(2026, 12, 12, 14, 30),
            DocumentNumber = "LAP-2026-PUB"
        });
        db.ReportPeriods.AddRange(periods);

        // ---- Masjid Al-Falah (data ringkas November–Desember 2026) ----
        var falahTx = new List<TxDef>();
        AddAggregateMonth(falahTx, 2026, 11,
            ("Infak Jumat", 6_000_000m), ("Infak Harian", 2_800_000m), ("Sedekah", 1_600_000m), ("Donasi Pembangunan", 1_400_000m),
            ("Operasional", 1_900_000m), ("Listrik dan Air", 1_200_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 900_000m));
        AddAggregateMonth(falahTx, 2026, 12,
            ("Infak Jumat", 8_400_000m), ("Infak Harian", 3_200_000m), ("Sedekah", 1_500_000m), ("Donasi Pembangunan", 2_500_000m),
            ("Operasional", 2_100_000m), ("Listrik dan Air", 1_350_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 1_250_000m));
        await InsertTransactionsAsync(db, alFalah.Id, users[1].Id, users[5].Id, falahTx, catByName, isAlIkhlas: false);
        db.ReportPeriods.AddRange(
            new ReportPeriod { MosqueId = alFalah.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-11", OpeningBalance = 48_200_000m, PublishedAt = PeriodPublishedAt("2026-11"), DocumentNumber = "LAP-2026-11-PUB" },
            new ReportPeriod { MosqueId = alFalah.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-12", OpeningBalance = 55_200_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-12-PUB" },
            new ReportPeriod { MosqueId = alFalah.Id, Mode = ReportModes.Annual, PeriodKey = "2026", OpeningBalance = 48_200_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-PUB" }
        );

        // ---- Masjid Baitul Hikmah (data ringkas November–Desember 2026) ----
        var hikmahTx = new List<TxDef>();
        AddAggregateMonth(hikmahTx, 2026, 11,
            ("Infak Jumat", 4_200_000m), ("Infak Harian", 1_900_000m), ("Sedekah", 1_100_000m), ("Donasi Pembangunan", 2_000_000m),
            ("Operasional", 1_500_000m), ("Listrik dan Air", 950_000m), ("Kebersihan", 600_000m), ("Kegiatan Keagamaan", 750_000m));
        AddAggregateMonth(hikmahTx, 2026, 12,
            ("Infak Jumat", 5_100_000m), ("Infak Harian", 2_100_000m), ("Sedekah", 1_300_000m), ("Donasi Pembangunan", 3_400_000m),
            ("Operasional", 1_700_000m), ("Listrik dan Air", 1_050_000m), ("Kebersihan", 650_000m), ("Kegiatan Keagamaan", 800_000m));
        await InsertTransactionsAsync(db, baitulHikmah.Id, users[2].Id, users[6].Id, hikmahTx, catByName, isAlIkhlas: false);
        db.ReportPeriods.AddRange(
            new ReportPeriod { MosqueId = baitulHikmah.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-11", OpeningBalance = 28_500_000m, PublishedAt = PeriodPublishedAt("2026-11"), DocumentNumber = "LAP-2026-11-PUB" },
            new ReportPeriod { MosqueId = baitulHikmah.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-12", OpeningBalance = 33_900_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-12-PUB" },
            new ReportPeriod { MosqueId = baitulHikmah.Id, Mode = ReportModes.Annual, PeriodKey = "2026", OpeningBalance = 28_500_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-PUB" }
        );

        await db.SaveChangesAsync();
        await EnsurePublicDemoTenantAsync(db, logger, subOptions);
        await EnsurePortalContentSeedAsync(db, logger, seedDevMosques: true);
        logger.LogInformation("Seeding selesai.");
    }

    /// <summary>
    /// Idempotent illustrative content seed for the public demo tenant and (in Development only)
    /// the local demo mosques: two announcements (Ramadan &amp; Eid), one gallery photo using the
    /// bundled hero image, and a clearly-labelled sample QRIS image. Real mosques in Production
    /// start with no portal content and upload their own banners, photos and QRIS from the panel.
    /// </summary>
    private static async Task EnsurePortalContentSeedAsync(AppDbContext db, ILogger logger, bool seedDevMosques)
    {
        var slugs = new List<string> { "demo" };
        if (seedDevMosques) slugs.AddRange(new[] { "al-ikhlas", "al-falah", "baitul-hikmah" });

        var mosques = await db.Mosques.Where(m => slugs.Contains(m.Slug)).OrderBy(m => m.Id).ToListAsync();
        var added = 0;
        var now = DateTime.UtcNow;

        foreach (var m in mosques)
        {
            if (!await db.Announcements.AnyAsync(a => a.MosqueId == m.Id))
            {
                db.Announcements.AddRange(
                    new Announcement
                    {
                        MosqueId = m.Id,
                        Title = "Kegiatan Ramadan 1447 H",
                        Subtitle = $"Jadwal kajian tarawih, buka puasa bersama, dan program santunan jamaah {m.Name}. Mari berbagi kebaikan di bulan penuh berkah.",
                        ImageUrl = "/images/hero-mosque.jpg",
                        LinkUrl = "/laporan",
                        IsActive = true,
                        SortOrder = 1,
                        CreatedAt = now
                    },
                    new Announcement
                    {
                        MosqueId = m.Id,
                        Title = "Selamat Menyambut Idul Fitri 1447 H",
                        Subtitle = $"Mohon maaf lahir dan batin dari seluruh pengurus {m.Name}.",
                        ImageUrl = "/images/hero-mosque.jpg",
                        LinkUrl = null,
                        IsActive = true,
                        SortOrder = 2,
                        CreatedAt = now
                    });
                added += 2;
            }

            if (!await db.MosquePhotos.AnyAsync(p => p.MosqueId == m.Id))
            {
                db.MosquePhotos.Add(new MosquePhoto
                {
                    MosqueId = m.Id,
                    ImageUrl = "/images/hero-mosque.jpg",
                    Caption = $"{m.Name}, {m.Area}",
                    IsCover = true,
                    SortOrder = 1,
                    CreatedAt = now
                });
                added++;
            }

            // Sample QRIS: only illustrative for demo (and local dev mosques); not scannable.
            if ((m.Slug == "demo" || seedDevMosques) && string.IsNullOrEmpty(m.QrisImageUrl))
            {
                m.QrisImageUrl = "/images/sample-qris.png";
                m.QrisMerchantName = m.Slug == "demo" ? "Masjid Al-Amanah (Contoh)" : $"{m.Name} (Contoh)";
                added++;
            }
        }

        if (db.ChangeTracker.HasChanges())
        {
            await db.SaveChangesAsync();
            logger.LogInformation("Konten contoh portal publik ditambahkan: {Count} item.", added);
        }
    }

    /// <summary>Seeds the single subscription package offered on the landing page (idempotent).</summary>
    private static async Task EnsureSubscriptionPlansAsync(AppDbContext db, ILogger logger)
    {
        if (await db.SubscriptionPlans.AnyAsync(p => p.Code == "masjid")) return;

        db.SubscriptionPlans.Add(new SubscriptionPlan
        {
            Code = "masjid",
            Name = "Paket Masjid AMANIRA",
            Tagline = "Satu paket lengkap untuk menghadirkan transparansi keuangan masjid kepada jamaah.",
            MonthlyPrice = 50_000m,
            YearlyPrice = 500_000m,
            TrialDays = 14,
            Features = string.Join('\n', new[]
            {
                "Portal publik transparansi di subdomain resmi masjid",
                "Panel Bendahara DKM & Ketua DKM dengan alur persetujuan berjenjang",
                "Laporan bulanan & tahunan siap unduh PDF",
                "Riwayat transaksi publik dengan pencarian dan rincian",
                "Data setiap masjid terisolasi di subdomainnya sendiri",
                "Dukungan Admin AMANIRA untuk aktivasi dan perpanjangan"
            }),
            IsActive = true,
            SortOrder = 1
        });
        await db.SaveChangesAsync();
        logger.LogInformation("Paket langganan dasar ditambahkan.");
    }

    /// <summary>
    /// Keeps the regular local development mosques active so the local demo environment
    /// never locks itself out; only the public demo tenant and newly created mosques are
    /// subject to trial/subscription periods.
    /// </summary>
    private static async Task EnsureDevLegacySubscriptionsAsync(AppDbContext db, ILogger logger)
    {
        var legacy = await db.Mosques
            .Where(m => !m.IsDemo && m.TrialEndsAt == null && m.SubscriptionEndsAt == null)
            .ToListAsync();
        if (legacy.Count == 0) return;
        var until = DateTime.UtcNow.AddYears(2);
        foreach (var m in legacy) m.SubscriptionEndsAt = until;
        await db.SaveChangesAsync();
        logger.LogInformation("Langganan lingkungan development diaktifkan untuk {Count} masjid.", legacy.Count);
    }

    /// <summary>
    /// Public read-only demo tenant (e.g. demo.amanira.id). Accounts get a random, unknown
    /// password hash and can only sign in through the demo login endpoint; the API keeps
    /// demo sessions read-only. Idempotent: skipped once any demo mosque exists.
    /// </summary>
    private static async Task EnsurePublicDemoTenantAsync(AppDbContext db, ILogger logger, SubscriptionOptions options)
    {
        if (await db.Mosques.AnyAsync(m => m.IsDemo)) return;

        var slug = options.DemoMosqueSlug;
        if (await db.Mosques.AnyAsync(m => m.Slug == slug))
        {
            logger.LogWarning("Slug '{Slug}' sudah dipakai masjid lain; tenant demo tidak dibuat.", slug);
            return;
        }

        var catByName = await EnsureCategoriesAsync(db, logger);
        var now = DateTime.UtcNow;
        var demo = new Mosque
        {
            Slug = slug,
            Name = "Masjid Al-Amanah",
            Area = "Cilandak, Jakarta Selatan",
            Address = "Jl. Cilandak Tengah No. 24, Cilandak, Jakarta Selatan 12430",
            Phone = "(021) 7650-1124",
            Email = "sekretariat@masjidal-amanah.example.id",
            Description = "Masjid Al-Amanah adalah masjid contoh pada portal demo AMANIRA. Seluruh angka, transaksi, dan laporan di portal ini merupakan data ilustratif untuk memperlihatkan cara jamaah memantau pengelolaan dana masjid secara transparan.",
            TransparencyStatement = "Pengurus Masjid Al-Amanah berkomitmen mengelola seluruh dana infak, sedekah, donasi, dan kas masjid secara amanah. Pada portal demo ini, setiap transaksi yang telah diperiksa dan disetujui pengurus ditampilkan sebagai contoh alur publikasi laporan keuangan masjid.\n\nData pada portal demo bersifat ilustratif dan tidak mewakili keuangan masjid sungguhan. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak pernah dipublikasikan.",
            PrivacyNote = "Portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            OfficeHours = "Senin – Sabtu, 08.00 – 16.00 WIB",
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = "Data contoh untuk demo publik",
            ImageUrl = "/images/hero-mosque.jpg",
            IsDemo = true,
            TrialEndsAt = null,
            SubscriptionEndsAt = null
        };
        db.Mosques.Add(demo);
        await db.SaveChangesAsync();

        var hasher = new PasswordHasher<User>();
        User DemoUser(string name, string email, string role)
        {
            var user = new User
            {
                Name = name,
                Email = email,
                Role = role,
                MosqueId = demo.Id,
                Mosque = demo,
                CreatedAt = now.AddDays(-30)
            };
            // Unknown random password: demo accounts only sign in via POST /api/demo/login.
            user.PasswordHash = hasher.HashPassword(user, Convert.ToHexString(
                System.Security.Cryptography.RandomNumberGenerator.GetBytes(24)) + "aA1!");
            return user;
        }

        var bendahara = DemoUser("Rahmat Hidayat, S.E.", "demo.bendahara@amanira.id", Roles.Bendahara);
        var ketua = DemoUser("H. Abdullah Syafi'i, M.A.", "demo.ketua@amanira.id", Roles.Ketua);
        db.Users.AddRange(bendahara, ketua);
        await db.SaveChangesAsync();

        var demoTx = new List<TxDef>();
        AddAggregateMonth(demoTx, 2026, 11,
            ("Infak Jumat", 6_000_000m), ("Infak Harian", 2_800_000m), ("Sedekah", 1_600_000m), ("Donasi Pembangunan", 1_400_000m),
            ("Operasional", 1_900_000m), ("Listrik dan Air", 1_200_000m), ("Kebersihan", 800_000m), ("Kegiatan Keagamaan", 900_000m));
        AddAggregateMonth(demoTx, 2026, 12,
            ("Infak Jumat", 8_400_000m), ("Infak Harian", 3_200_000m), ("Sedekah", 1_500_000m), ("Donasi Pembangunan", 2_500_000m),
            ("Operasional", 2_100_000m), ("Listrik dan Air", 1_350_000m), ("Kebersihan", 900_000m), ("Kegiatan Keagamaan", 1_250_000m));
        // Contoh antrean transaksi yang belum disetujui (tidak dihitung ke laporan publik).
        Add(demoTx, 2026, 12, 15, "Infak kajian Ahad pagi", "Infak Harian", 1_250_000m,
            "Rekap kotak infak kajian Ahad pagi pekan ketiga Desember.", status: TxStatuses.Pending);
        Add(demoTx, 2026, 12, 16, "Pembelian perlengkapan kebersihan", "Kebersihan", 375_000m,
            "Pengadaan sapu, pel, dan cairan pembersih untuk area wudhu.", status: TxStatuses.Pending);

        await InsertTransactionsAsync(db, demo.Id, bendahara.Id, ketua.Id, demoTx, catByName, isAlIkhlas: false);
        db.ReportPeriods.AddRange(
            new ReportPeriod { MosqueId = demo.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-11", OpeningBalance = 24_500_000m, PublishedAt = PeriodPublishedAt("2026-11"), DocumentNumber = "LAP-2026-11-PUB" },
            new ReportPeriod { MosqueId = demo.Id, Mode = ReportModes.Monthly, PeriodKey = "2026-12", OpeningBalance = 31_500_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-12-PUB" },
            new ReportPeriod { MosqueId = demo.Id, Mode = ReportModes.Annual, PeriodKey = "2026", OpeningBalance = 24_500_000m, PublishedAt = PeriodPublishedAt("2026-12"), DocumentNumber = "LAP-2026-PUB" }
        );
        await db.SaveChangesAsync();
        logger.LogInformation("Tenant demo publik dibuat: {Slug} ({Name}).", demo.Slug, demo.Name);
    }

    /// <summary>
    /// Guarantees that the system-wide administrator account exists, also for databases
    /// that were seeded before mosque/user management was introduced.
    /// </summary>
    private static async Task EnsureDemoSystemAdminAsync(AppDbContext db, ILogger logger)
    {
        if (await db.Users.AnyAsync(u => u.Role == Roles.AdminSistem)) return;

        var mosque = await db.Mosques.Where(m => !m.IsDemo).OrderBy(m => m.Id).FirstOrDefaultAsync();
        if (mosque == null) return;

        var hasher = new PasswordHasher<User>();
        var admin = NewUser(hasher, "Admin AMANIRA", "admin@amanira.id", Roles.AdminSistem, mosque);
        admin.CreatedAt = DateTime.UtcNow;
        db.Users.Add(admin);
        await db.SaveChangesAsync();
        logger.LogInformation("Akun Admin Sistem dibuat: {Email}", admin.Email);
    }

    /// <summary>
    /// Guarantees that every seeded mosque has a Ketua DKM account so transactions submitted
    /// by the Bendahara DKM can be approved and published (also on databases seeded earlier).
    /// </summary>
    private static async Task EnsureDemoKetuaAccountsAsync(AppDbContext db, ILogger logger)
    {
        var hasher = new PasswordHasher<User>();
        foreach (var (slug, name, email) in KetuaSeed)
        {
            var mosque = await db.Mosques.FirstOrDefaultAsync(m => m.Slug == slug);
            if (mosque == null) continue;
            if (await db.Users.AnyAsync(u => u.MosqueId == mosque.Id && u.Role == Roles.Ketua)) continue;
            if (await db.Users.AnyAsync(u => u.Email.ToLower() == email)) continue;

            var ketua = NewUser(hasher, name, email, Roles.Ketua, mosque);
            ketua.CreatedAt = DateTime.UtcNow;
            db.Users.Add(ketua);
            await db.SaveChangesAsync();
            logger.LogInformation("Akun Ketua DKM dibuat: {Email}", ketua.Email);
        }
    }

    private static async Task<Dictionary<string, Category>> EnsureCategoriesAsync(AppDbContext db, ILogger logger)
    {
        var existing = await db.Categories.ToListAsync();
        var byName = existing.ToDictionary(c => c.Name, StringComparer.OrdinalIgnoreCase);
        var added = 0;
        foreach (var (name, type, sort) in CategorySeed)
        {
            if (byName.ContainsKey(name)) continue;
            var category = new Category { Name = name, Type = type, SortOrder = sort };
            db.Categories.Add(category);
            byName[name] = category;
            added++;
        }
        if (added > 0)
        {
            await db.SaveChangesAsync();
            logger.LogInformation("Kategori dasar ditambahkan: {Count}", added);
        }
        return byName;
    }

    /// <summary>
    /// Production-safe seeding: base categories + initial Admin Sistem (and the first mosque when the
    /// database has none yet) taken from environment variables. No demo mosques, transactions or
    /// known-password demo accounts are ever created here. Idempotent: once an Admin Sistem exists
    /// the initial seed is skipped, so restarts never reset credentials or duplicate data.
    /// </summary>
    private static async Task SeedProductionAsync(
        AppDbContext db, ILogger logger, IConfiguration config, SubscriptionOptions options)
    {
        await EnsureCategoriesAsync(db, logger);
        await EnsureSubscriptionPlansAsync(db, logger);
        // The read-only demo tenant is part of the product (linked from the landing page).
        await EnsurePublicDemoTenantAsync(db, logger, options);
        await EnsurePortalContentSeedAsync(db, logger, seedDevMosques: false);

        if (await db.Users.AnyAsync(u => u.Role == Roles.AdminSistem))
        {
            logger.LogInformation("Database produksi sudah memiliki Admin Sistem; seed awal dilewati.");
            return;
        }

        var adminName = (config["Seed:Admin:Name"] ?? "Admin AMANIRA").Trim();
        var adminEmail = (config["Seed:Admin:Email"] ?? "").Trim().ToLowerInvariant();
        var adminPassword = config["Seed:Admin:Password"] ?? "";

        if (adminEmail.Length == 0 || adminPassword.Length == 0)
        {
            throw new InvalidOperationException(
                "Seed Admin Sistem awal belum dikonfigurasi. Set environment variable Seed__Admin__Email dan " +
                "Seed__Admin__Password (minimal 12 karakter), serta Seed__Mosque__Name, Seed__Mosque__Area, dan " +
                "Seed__Mosque__Address untuk masjid pertama, lalu jalankan ulang backend.");
        }

        if (adminName.Length < 2 || adminName.Length > 120)
            throw new InvalidOperationException("Seed__Admin__Name harus 2–120 karakter.");
        if (adminEmail.Length > 160 || !EmailPattern.IsMatch(adminEmail))
            throw new InvalidOperationException("Seed__Admin__Email bukan format email yang valid.");
        if (adminPassword.Length < 12)
            throw new InvalidOperationException("Seed__Admin__Password minimal 12 karakter agar aman untuk produksi.");
        if (adminPassword.Length > 100)
            throw new InvalidOperationException("Seed__Admin__Password maksimal 100 karakter.");

        if (await db.Users.AnyAsync(u => u.Email.ToLower() == adminEmail))
        {
            throw new InvalidOperationException(
                $"Email '{adminEmail}' sudah digunakan akun lain. Gunakan Seed__Admin__Email yang berbeda.");
        }

        // The public demo tenant also lives in the mosques table; never attach the real
        // Admin Sistem account to it.
        var mosque = await db.Mosques.Where(m => !m.IsDemo).OrderBy(m => m.Id).FirstOrDefaultAsync();
        if (mosque == null)
        {
            mosque = await CreateInitialMosqueAsync(db, config, logger);
        }

        var hasher = new PasswordHasher<User>();
        var admin = new User
        {
            Name = adminName,
            Email = adminEmail,
            Role = Roles.AdminSistem,
            MosqueId = mosque.Id,
            Mosque = mosque,
            CreatedAt = DateTime.UtcNow
        };
        admin.PasswordHash = hasher.HashPassword(admin, adminPassword);
        db.Users.Add(admin);
        await db.SaveChangesAsync();
        logger.LogInformation("Admin Sistem awal dibuat: {Email} (masjid: {Mosque}).", admin.Email, mosque.Name);
    }

    private static async Task<Mosque> CreateInitialMosqueAsync(AppDbContext db, IConfiguration config, ILogger logger)
    {
        var name = (config["Seed:Mosque:Name"] ?? "").Trim();
        var area = (config["Seed:Mosque:Area"] ?? "").Trim();
        var address = (config["Seed:Mosque:Address"] ?? "").Trim();

        if (name.Length < 3 || name.Length > 160)
            throw new InvalidOperationException(
                "Belum ada masjid di database. Set Seed__Mosque__Name (3–160 karakter) untuk membuat masjid pertama.");
        if (area.Length < 2 || area.Length > 160)
            throw new InvalidOperationException("Set Seed__Mosque__Area (2–160 karakter) untuk membuat masjid pertama.");
        if (address.Length < 5 || address.Length > 300)
            throw new InvalidOperationException("Set Seed__Mosque__Address (5–300 karakter) untuk membuat masjid pertama.");

        var phone = Clean(config["Seed:Mosque:Phone"]);
        if (phone is { Length: > 60 })
            throw new InvalidOperationException("Seed__Mosque__Phone maksimal 60 karakter.");

        var email = Clean(config["Seed:Mosque:Email"])?.ToLowerInvariant();
        if (email is { Length: > 160 })
            throw new InvalidOperationException("Seed__Mosque__Email maksimal 160 karakter.");
        if (email != null && !EmailPattern.IsMatch(email))
            throw new InvalidOperationException("Seed__Mosque__Email bukan format email yang valid.");

        var openingRaw = (config["Seed:Mosque:OpeningBalance"] ?? "0").Trim();
        if (!decimal.TryParse(openingRaw.Length == 0 ? "0" : openingRaw, NumberStyles.Number,
                CultureInfo.InvariantCulture, out var opening))
            throw new InvalidOperationException(
                "Seed__Mosque__OpeningBalance harus berupa angka tanpa pemisah ribuan (contoh: 0 atau 15000000).");
        if (opening < 0 || opening > 999_999_999_999m)
            throw new InvalidOperationException("Seed__Mosque__OpeningBalance tidak boleh negatif atau terlalu besar.");
        opening = Math.Round(opening, 0, MidpointRounding.AwayFromZero);

        var existingSlugs = await db.Mosques.AsNoTracking().Select(m => m.Slug).ToListAsync();
        var slug = Slugs.GenerateUniqueSlug(name, existingSlugs);
        var today = Labels.TodayWib();
        var monthKey = $"{today.Year}-{today.Month:00}";
        var yearKey = today.Year.ToString();
        var now = DateTime.UtcNow;
        var trialDays = await db.SubscriptionPlans
            .Where(p => p.IsActive)
            .OrderBy(p => p.SortOrder)
            .Select(p => (int?)p.TrialDays)
            .FirstOrDefaultAsync() ?? MosqueProvisioning.DefaultTrialDays;

        var mosque = new Mosque
        {
            Slug = slug,
            Name = name,
            Area = area,
            Address = address,
            Phone = phone,
            Email = email,
            IsDemo = false,
            TrialEndsAt = now.AddDays(Math.Max(1, trialDays)),
            SubscriptionEndsAt = null,
            Description =
                $"{name} adalah masjid di {area}. Pengurus mempublikasikan laporan keuangan masjid melalui portal AMANIRA agar pengelolaan dana dapat dipantau jamaah.",
            TransparencyStatement =
                $"Pengurus {name} berkomitmen mengelola seluruh dana infak, sedekah, donasi, dan kas masjid secara amanah sesuai prinsip syariah dan ketentuan organisasi. Setiap transaksi yang telah diperiksa dan disetujui pengurus dipublikasikan pada portal ini agar dapat dipantau oleh seluruh jamaah.\n\n" +
                "Kami tidak pernah mempublikasikan data pribadi donatur, nomor rekening, catatan internal pengurus, maupun dokumen bukti transaksi. Informasi yang tersedia untuk publik terbatas pada keterangan umum, kategori, jenis, nominal, dan catatan publik yang telah disetujui.",
            PrivacyNote =
                "Demi menjaga amanah dan privasi jamaah, portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = $"Arsip tersedia sejak {today.Year}",
            ImageUrl = "/images/hero-mosque.jpg"
        };
        db.Mosques.Add(mosque);
        await db.SaveChangesAsync();

        db.ReportPeriods.AddRange(
            new ReportPeriod
            {
                MosqueId = mosque.Id,
                Mode = ReportModes.Monthly,
                PeriodKey = monthKey,
                OpeningBalance = opening,
                PublishedAt = now,
                DocumentNumber = $"LAP-{monthKey}-PUB"
            },
            new ReportPeriod
            {
                MosqueId = mosque.Id,
                Mode = ReportModes.Annual,
                PeriodKey = yearKey,
                OpeningBalance = opening,
                PublishedAt = now,
                DocumentNumber = $"LAP-{yearKey}-PUB"
            });
        await db.SaveChangesAsync();
        logger.LogInformation("Masjid awal produksi dibuat: {Mosque} (/{Slug}).", mosque.Name, mosque.Slug);
        return mosque;
    }

    private static string? Clean(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    private static User NewUser(PasswordHasher<User> hasher, string name, string email, string role, Mosque mosque)
    {
        var user = new User
        {
            Name = name,
            Email = email,
            Role = role,
            MosqueId = mosque.Id,
            Mosque = mosque,
            CreatedAt = Labels.WibToUtc(2026, 1, 2, 9, 0)
        };
        user.PasswordHash = hasher.HashPassword(user, DemoPassword);
        return user;
    }

    private static DateTime PeriodPublishedAt(string monthKey)
    {
        if (monthKey == "2026-12") return Labels.WibToUtc(2026, 12, 12, 14, 30);
        var (y, m) = Labels.ParseMonthKey(monthKey);
        var next = new DateOnly(y, m, 1).AddMonths(1);
        return Labels.WibToUtc(next.Year, next.Month, 2, 9, 0);
    }

    private static void Add(List<TxDef> list, int year, int month, int day, string desc, string cat, decimal amount,
        string note, string? reference = null, string status = TxStatuses.Published)
    {
        list.Add(new TxDef
        {
            Date = new DateOnly(year, month, day),
            Desc = desc,
            Cat = cat,
            Type = IncomeCats.Contains(cat) ? TxTypes.Income : TxTypes.Expense,
            Amount = amount,
            Note = note,
            Ref = reference,
            Status = status
        });
    }

    private static void AddAggregateMonth(List<TxDef> list, int year, int month, params (string Cat, decimal Amount)[] items)
    {
        var monthName = MonthNames[month];
        foreach (var (cat, amount) in items)
        {
            if (amount <= 0) continue;
            var day = CategoryDay[cat];
            var (desc, note) = cat switch
            {
                "Infak Jumat" => ($"Infak Jumat bulan {monthName}",
                    $"Rekapitulasi penerimaan kotak infak Shalat Jumat sepanjang bulan {monthName} {year}."),
                "Infak Harian" => ("Infak harian kotak masjid",
                    $"Rekapitulasi kotak infak harian bulan {monthName} {year}."),
                "Sedekah" => ("Sedekah jamaah",
                    "Penghimpunan sedekah jamaah untuk kegiatan sosial dan keagamaan masjid."),
                "Donasi Pembangunan" => ("Donasi pembangunan & pemeliharaan masjid",
                    "Sumbangan jamaah untuk pemeliharaan sarana dan prasarana masjid."),
                "Operasional" => ("Operasional & pemeliharaan masjid",
                    "Honor petugas, konsumsi kegiatan, dan kebutuhan operasional harian masjid."),
                "Listrik dan Air" => ("Tagihan listrik dan air",
                    $"Pembayaran tagihan listrik PLN dan air PDAM bulan {monthName} {year}."),
                "Kebersihan" => ("Petugas & perlengkapan kebersihan",
                    "Insentif petugas kebersihan dan pengadaan perlengkapan kebersihan masjid."),
                _ => ("Kegiatan keagamaan & sosial",
                    "Penyelenggaraan kajian, pembinaan jamaah, dan kegiatan sosial masjid.")
            };

            if (cat == "Kegiatan Keagamaan" && month == 2)
            {
                desc = "Kegiatan Ramadan & buka puasa bersama";
                note = "Konsumsi buka puasa bersama dan kajian Ramadan awal.";
            }
            else if (cat == "Kegiatan Keagamaan" && month == 3)
            {
                desc = "Rangkaian kegiatan Ramadan & Idul Fitri";
                note = "Santunan, buka puasa bersama, dan operasional Salat Idul Fitri 1447 H.";
            }
            else if (cat == "Kegiatan Keagamaan" && month == 6)
            {
                desc = "Santunan & kegiatan Idul Adha";
                note = "Pengelolaan hewan kurban, distribusi daging, dan santunan jamaah.";
            }
            else if (cat == "Operasional" && month == 4)
            {
                desc = "Operasional & pemeliharaan pasca-Idul Fitri";
                note = "Perawatan sarana masjid, honor petugas, dan kebutuhan operasional bulanan.";
            }

            list.Add(new TxDef
            {
                Date = new DateOnly(year, month, day),
                Desc = desc,
                Cat = cat,
                Type = IncomeCats.Contains(cat) ? TxTypes.Income : TxTypes.Expense,
                Amount = amount,
                Note = note
            });
        }
    }

    private static async Task InsertTransactionsAsync(AppDbContext db, int mosqueId, int creatorUserId, int approverUserId,
        List<TxDef> defs, Dictionary<string, Category> catByName, bool isAlIkhlas)
    {
        var reserved = defs.Where(d => d.Ref != null).Select(d => d.Ref!).ToHashSet();
        var used = new HashSet<string>(reserved);
        var nextSeq = new Dictionary<DateOnly, int>();

        var entities = new List<Transaction>();
        foreach (var d in defs)
        {
            var reference = d.Ref;
            if (reference == null)
            {
                if (!nextSeq.TryGetValue(d.Date, out var seq)) seq = 1;
                string candidate;
                do
                {
                    candidate = $"PUB-{d.Date:yyyyMMdd}-{seq:00}";
                    seq++;
                } while (used.Contains(candidate));
                nextSeq[d.Date] = seq;
                used.Add(candidate);
                reference = candidate;
            }

            var cat = catByName[d.Cat];
            var published = d.Status == TxStatuses.Published;
            var periodKey = $"{d.Date.Year}-{d.Date.Month:00}";
            var publishedAt = PeriodPublishedAt(periodKey);
            var createdAt = published
                ? publishedAt.AddHours(-3)
                : Labels.WibToUtc(2026, 12, d.Date.Day, 10, 0);

            var entity = new Transaction
            {
                MosqueId = mosqueId,
                Reference = reference,
                TxDate = d.Date,
                Description = d.Desc,
                CategoryId = cat.Id,
                Type = d.Type,
                Amount = d.Amount,
                PublicNote = d.Note,
                InternalNote = published ? null : "Dientri oleh bendahara melalui panel pengurus; menunggu verifikasi bukti fisik.",
                DonorName = published ? null : (d.Type == TxTypes.Income ? "Hamba Allah (nama donatur tercatat di buku kas internal)" : null),
                Status = d.Status,
                CreatedAt = createdAt,
                CreatedByUserId = creatorUserId,
                PublishedAt = published ? publishedAt : null,
                PublishedByUserId = published ? approverUserId : null
            };
            entities.Add(entity);
        }

        db.Transactions.AddRange(entities);
        await db.SaveChangesAsync();
    }
}
