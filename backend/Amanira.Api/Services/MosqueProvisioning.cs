using Amanira.Api.Data;
using Amanira.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Services;

/// <summary>
/// Creates a mosque with the standard public profile defaults and its first monthly/annual
/// report periods. Shared by Admin Sistem (direct add + activation from a subscription order).
/// </summary>
public static class MosqueProvisioning
{
    public const int DefaultTrialDays = 14;

    public static async Task<Mosque> CreateAsync(
        AppDbContext db,
        string name,
        string area,
        string address,
        string? phone,
        string? email,
        string? description,
        string? officeHours,
        decimal opening,
        int trialDays,
        DateTime nowUtc)
    {
        var existingSlugs = await db.Mosques.AsNoTracking().Select(m => m.Slug).ToListAsync();
        var slug = Slugs.GenerateUniqueSlug(name, existingSlugs);
        var today = DateOnly.FromDateTime(Labels.ToWibLocal(nowUtc));
        var monthKey = $"{today.Year}-{today.Month:00}";
        var yearKey = today.Year.ToString();

        var mosque = new Mosque
        {
            Slug = slug,
            Name = name,
            Area = area,
            Address = address,
            Phone = phone,
            Email = email,
            Description = description ??
                $"{name} adalah masjid di {area}. Pengurus mempublikasikan laporan keuangan masjid melalui portal AMANIRA agar pengelolaan dana dapat dipantau jamaah.",
            TransparencyStatement =
                $"Pengurus {name} berkomitmen mengelola seluruh dana infak, sedekah, donasi, dan kas masjid secara amanah sesuai prinsip syariah dan ketentuan organisasi. Setiap transaksi yang telah diperiksa dan disetujui pengurus dipublikasikan pada portal ini agar dapat dipantau oleh seluruh jamaah.\n\n" +
                "Kami tidak pernah mempublikasikan data pribadi donatur, nomor rekening, catatan internal pengurus, maupun dokumen bukti transaksi. Informasi yang tersedia untuk publik terbatas pada keterangan umum, kategori, jenis, nominal, dan catatan publik yang telah disetujui.",
            PrivacyNote =
                "Demi menjaga amanah dan privasi jamaah, portal publik hanya menampilkan keterangan umum, kategori, jenis, dan nominal transaksi yang telah disetujui pengurus. Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak dipublikasikan.",
            OfficeHours = officeHours,
            ReportingCycle = "Bulanan & Tahunan",
            ArchiveNote = $"Arsip tersedia sejak {today.Year}",
            ImageUrl = "/images/hero-mosque.jpg",
            IsDemo = false,
            TrialEndsAt = nowUtc.AddDays(Math.Max(1, trialDays)),
            SubscriptionEndsAt = null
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
                PublishedAt = nowUtc,
                DocumentNumber = $"LAP-{monthKey}-PUB"
            },
            new ReportPeriod
            {
                MosqueId = mosque.Id,
                Mode = ReportModes.Annual,
                PeriodKey = yearKey,
                OpeningBalance = opening,
                PublishedAt = nowUtc,
                DocumentNumber = $"LAP-{yearKey}-PUB"
            });
        await db.SaveChangesAsync();

        return mosque;
    }
}
