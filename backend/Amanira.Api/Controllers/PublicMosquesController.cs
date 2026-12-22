using System.Security.Cryptography;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

[ApiController]
[Route("api/mosques")]
public class PublicMosquesController : ControllerBase
{
    private const string QrisAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private readonly AppDbContext _db;
    private readonly TenantContext _tenant;

    public PublicMosquesController(AppDbContext db, TenantContext tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    private static string RandomToken(int length)
    {
        var chars = new char[length];
        for (var i = 0; i < length; i++) chars[i] = QrisAlphabet[RandomNumberGenerator.GetInt32(QrisAlphabet.Length)];
        return new string(chars);
    }

    private static string? CleanText(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    // ---------------------------------------------------------------- list
    [HttpGet]
    public async Task<ActionResult<List<MosqueSummaryDto>>> GetMosques()
    {
        var query = _db.Mosques.AsNoTracking();
        if (_tenant.IsMosque)
            query = query.Where(m => m.Id == _tenant.MosqueId);
        else if (_tenant.IsCentral)
            // The public demo tenant is reachable at demo.<root> but is not a customer masjid.
            query = query.Where(m => !m.IsDemo);

        var mosques = await query
            .OrderBy(m => m.Id)
            .Select(m => new MosqueSummaryDto(m.Slug, m.Name, m.Area, m.IsDemo))
            .ToListAsync();
        return Ok(mosques);
    }

    // ---------------------------------------------------------------- profile
    [HttpGet("{slug}")]
    public async Task<ActionResult<MosqueProfileDto>> GetProfile(string slug)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var latestPeriod = await _db.ReportPeriods
            .Where(r => r.MosqueId == mosque.Id && r.Mode == ReportModes.Monthly)
            .OrderByDescending(r => r.PeriodKey)
            .FirstOrDefaultAsync();

        var lastPublished = await _db.Transactions
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published && t.PublishedAt != null)
            .MaxAsync(t => (DateTime?)t.PublishedAt);

        if (latestPeriod != null && (lastPublished == null || lastPublished < latestPeriod.PublishedAt))
            lastPublished = latestPeriod.PublishedAt;

        var dto = new MosqueProfileDto(
            mosque.Slug, mosque.Name, mosque.Area, mosque.Address, mosque.Phone, mosque.Email,
            mosque.Description, mosque.TransparencyStatement, mosque.PrivacyNote,
            mosque.OfficeHours, mosque.ReportingCycle, mosque.ArchiveNote,
            mosque.InstagramLabel, mosque.InstagramUrl, mosque.YoutubeLabel, mosque.YoutubeUrl,
            mosque.ImageUrl,
            latestPeriod?.PeriodKey,
            latestPeriod != null ? Labels.MonthLong(latestPeriod.PeriodKey) : null,
            lastPublished);

        return Ok(dto);
    }

    // ---------------------------------------------------------------- overview (home)
    [HttpGet("{slug}/overview")]
    public async Task<ActionResult<OverviewDto>> GetOverview(string slug)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var periods = await _db.ReportPeriods
            .Where(r => r.MosqueId == mosque.Id && r.Mode == ReportModes.Monthly)
            .OrderByDescending(r => r.PeriodKey)
            .ToListAsync();
        var latest = periods.FirstOrDefault();
        if (latest == null) return NotFound(new { message = "Belum ada periode laporan yang dipublikasikan." });

        var published = await _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published)
            .ToListAsync();

        var (y, m) = Labels.ParseMonthKey(latest.PeriodKey);
        var monthTx = published.Where(t => t.TxDate.Year == y && t.TxDate.Month == m).ToList();
        var totalIncome = monthTx.Where(t => t.Type == TxTypes.Income).Sum(t => t.Amount);
        var totalExpense = monthTx.Where(t => t.Type == TxTypes.Expense).Sum(t => t.Amount);
        var closing = latest.OpeningBalance + totalIncome - totalExpense;

        // Last 6 monthly periods, chronological for the bar chart
        var historyPeriods = periods.Take(6).Reverse().ToList();
        var cashflow = historyPeriods.Select(p =>
        {
            var (py, pm) = Labels.ParseMonthKey(p.PeriodKey);
            var rows = published.Where(t => t.TxDate.Year == py && t.TxDate.Month == pm).ToList();
            var inc = rows.Where(t => t.Type == TxTypes.Income).Sum(t => t.Amount);
            var exp = rows.Where(t => t.Type == TxTypes.Expense).Sum(t => t.Amount);
            return new CashflowPointDto(
                p.PeriodKey,
                Labels.MonthLong(p.PeriodKey),
                Labels.MonthShortOnly(p.PeriodKey),
                inc,
                exp,
                p.OpeningBalance,
                p.OpeningBalance + inc - exp);
        }).ToList();

        var incomeByCategory = BuildCategoryList(monthTx.Where(t => t.Type == TxTypes.Income), totalIncome);
        var expenseByCategory = BuildCategoryList(monthTx.Where(t => t.Type == TxTypes.Expense), totalExpense);
        var expenseForHome = GroupExpenseForHome(expenseByCategory, totalExpense);

        var recent = published
            .OrderByDescending(t => t.TxDate)
            .ThenByDescending(t => t.Id)
            .Take(4)
            .Select(ToPublicTransaction)
            .ToList();

        var lastPublished = published.Where(t => t.PublishedAt != null).Select(t => t.PublishedAt!.Value)
            .DefaultIfEmpty(latest.PublishedAt).Max();

        return Ok(new OverviewDto(
            new MosqueSummaryDto(mosque.Slug, mosque.Name, mosque.Area, mosque.IsDemo),
            latest.PeriodKey,
            Labels.MonthLong(latest.PeriodKey),
            latest.OpeningBalance,
            totalIncome,
            totalExpense,
            closing,
            monthTx.Count,
            cashflow,
            incomeByCategory,
            expenseForHome,
            recent,
            lastPublished));
    }

    // ---------------------------------------------------------------- transactions
    [HttpGet("{slug}/transactions")]
    public async Task<ActionResult<TransactionListDto>> GetTransactions(
        string slug, [FromQuery] string? search, [FromQuery] string? month,
        [FromQuery] string? category, [FromQuery] string? type)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var q = _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published);

        if (!string.IsNullOrWhiteSpace(month) && month.Length == 7)
        {
            var (y, m) = Labels.ParseMonthKey(month);
            q = q.Where(t => t.TxDate.Year == y && t.TxDate.Month == m);
        }
        if (!string.IsNullOrWhiteSpace(category))
            q = q.Where(t => t.Category.Name == category);
        if (!string.IsNullOrWhiteSpace(type) && type != "Semua")
            q = q.Where(t => t.Type == type);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(t => t.Description.ToLower().Contains(s)
                          || t.Category.Name.ToLower().Contains(s)
                          || t.Reference.ToLower().Contains(s));
        }

        var rows = await q
            .OrderByDescending(t => t.TxDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync();

        var items = rows.Select(ToPublicTransaction).ToList();
        return Ok(new TransactionListDto(items, items.Count));
    }

    [HttpGet("{slug}/transactions/{reference}")]
    public async Task<ActionResult<TransactionDetailDto>> GetTransaction(string slug, string reference)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var tx = await _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .FirstOrDefaultAsync(t => t.MosqueId == mosque.Id
                                   && t.Reference == reference
                                   && t.Status == TxStatuses.Published);
        if (tx == null) return NotFound(new { message = "Transaksi tidak ditemukan atau belum dipublikasikan." });

        var monthKey = $"{tx.TxDate.Year}-{tx.TxDate.Month:00}";
        var hasPeriod = await _db.ReportPeriods.AnyAsync(r =>
            r.MosqueId == mosque.Id && r.Mode == ReportModes.Monthly && r.PeriodKey == monthKey);

        return Ok(new TransactionDetailDto(
            ToPublicTransaction(tx),
            tx.Category.Name,
            tx.PublicNote,
            new MosqueSummaryDto(mosque.Slug, mosque.Name, mosque.Area, mosque.IsDemo),
            tx.PublishedAt,
            hasPeriod ? monthKey : null,
            hasPeriod ? Labels.MonthLong(monthKey) : null));
    }

    // ---------------------------------------------------------------- portal content (banners, gallery, QRIS)
    [HttpGet("{slug}/content")]
    public async Task<ActionResult<PublicPortalContentDto>> GetContent(string slug)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var announcements = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.MosqueId == mosque.Id && a.IsActive)
            .OrderBy(a => a.SortOrder)
            .ThenBy(a => a.Id)
            .Select(a => new PublicAnnouncementDto(a.Id, a.Title, a.Subtitle, a.ImageUrl, a.LinkUrl))
            .ToListAsync();

        var photos = await _db.MosquePhotos
            .AsNoTracking()
            .Where(p => p.MosqueId == mosque.Id)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .Select(p => new PublicPhotoDto(p.Id, p.ImageUrl, p.Caption, p.IsCover))
            .ToListAsync();

        var cover = photos.FirstOrDefault(p => p.IsCover)?.ImageUrl ?? mosque.ImageUrl;
        var qris = !string.IsNullOrWhiteSpace(mosque.QrisImageUrl)
            ? new PublicQrisDto(
                mosque.QrisImageUrl!,
                string.IsNullOrWhiteSpace(mosque.QrisMerchantName) ? mosque.Name : mosque.QrisMerchantName!,
                mosque.IsDemo)
            : null;

        return Ok(new PublicPortalContentDto(announcements, photos, cover, qris));
    }

    /// <summary>
    /// Public QRIS donation confirmation. The jamaah scans the mosque's static QRIS with any
    /// e-wallet/banking app, then confirms here. The confirmation records a PENDING donation
    /// (no income transaction yet); Bendahara DKM verifies the payment, which creates a pending
    /// income transaction, and Ketua DKM approves &amp; publishes it to the public report.
    /// </summary>
    [HttpPost("{slug}/qris-donations")]
    [EnableRateLimiting("donation")]
    public async Task<ActionResult<QrisDonationReceiptDto>> CreateQrisDonation(
        string slug, [FromBody] CreateQrisDonationRequest req)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        if (mosque.IsDemo)
            return StatusCode(StatusCodes.Status403Forbidden,
                new { message = "Portal demo bersifat ilustratif dan tidak menerima donasi QRIS." });
        if (string.IsNullOrWhiteSpace(mosque.QrisImageUrl))
            return BadRequest(new { message = "Masjid ini belum mengaktifkan QRIS sedekah/infak." });

        var requestedPurpose = (req.Purpose ?? "").Trim();
        string purpose;
        if (requestedPurpose.Equals("Sedekah", StringComparison.OrdinalIgnoreCase))
        {
            purpose = "Sedekah";
        }
        else if (requestedPurpose.Equals("Infak", StringComparison.OrdinalIgnoreCase)
                 || requestedPurpose.Equals("Infaq", StringComparison.OrdinalIgnoreCase))
        {
            purpose = "Infak";
        }
        else
        {
            return BadRequest(new { message = "Pilih tujuan donasi Sedekah atau Infak." });
        }

        if (req.Amount < 1_000m)
            return BadRequest(new { message = "Nominal donasi minimal Rp1.000." });
        if (req.Amount > 100_000_000m)
            return BadRequest(new { message = "Nominal donasi maksimal Rp100.000.000." });
        var amount = Math.Round(req.Amount, 0, MidpointRounding.AwayFromZero);

        var donorName = CleanText(req.DonorName);
        if (donorName is { Length: > 120 })
            return BadRequest(new { message = "Nama donatur maksimal 120 karakter." });
        var note = CleanText(req.Note);
        if (note is { Length: > 500 })
            return BadRequest(new { message = "Catatan maksimal 500 karakter." });

        var today = Labels.TodayWib();
        string qrisReference;
        do
        {
            qrisReference = $"QRS-{today:yyyyMMdd}-{RandomToken(6)}";
        } while (await _db.QrisDonations.AnyAsync(d => d.MosqueId == mosque.Id && d.Reference == qrisReference));

        var donation = new QrisDonation
        {
            MosqueId = mosque.Id,
            Reference = qrisReference,
            DonorName = donorName,
            Amount = amount,
            Purpose = purpose,
            Note = note,
            Status = QrisDonationStatuses.Pending,
            CreatedAt = DateTime.UtcNow
        };
        _db.QrisDonations.Add(donation);
        await _db.SaveChangesAsync();

        var receipt = new QrisDonationReceiptDto(
            donation.Reference,
            null,
            donation.Amount,
            donation.Purpose,
            donation.Status,
            donation.CreatedAt,
            "Konfirmasi diterima. Bendahara DKM akan memverifikasi pembayaran QRIS Anda; setelah disetujui Ketua DKM, donasi tampil di laporan pemasukan publik.");
        return Created($"/api/mosques/{slug}/qris-donations/{donation.Reference}", receipt);
    }

    // ---------------------------------------------------------------- reports
    [HttpGet("{slug}/reports")]
    public async Task<ActionResult<ReportOptionsDto>> GetReportOptions(string slug)
    {
        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var periods = await _db.ReportPeriods
            .AsNoTracking()
            .Where(r => r.MosqueId == mosque.Id)
            .OrderByDescending(r => r.PeriodKey)
            .ToListAsync();

        var monthly = periods.Where(p => p.Mode == ReportModes.Monthly)
            .Select(p => new PeriodOptionDto(p.PeriodKey, Labels.MonthLong(p.PeriodKey))).ToList();
        var annual = periods.Where(p => p.Mode == ReportModes.Annual)
            .Select(p => new PeriodOptionDto(p.PeriodKey, $"Tahun {p.PeriodKey}")).ToList();

        return Ok(new ReportOptionsDto(monthly, annual, monthly.FirstOrDefault()?.PeriodKey));
    }

    [HttpGet("{slug}/reports/{mode}/{periodKey}")]
    public async Task<ActionResult<ReportDto>> GetReport(string slug, string mode, string periodKey)
    {
        mode = mode.ToLowerInvariant();
        if (mode != ReportModes.Monthly && mode != ReportModes.Annual)
            return BadRequest(new { message = "Mode laporan tidak dikenal." });

        var mosque = await FindPublicMosqueAsync(slug);
        if (mosque == null) return MosqueNotFound();

        var period = await _db.ReportPeriods
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.MosqueId == mosque.Id && r.Mode == mode && r.PeriodKey == periodKey);
        if (period == null) return NotFound(new { message = "Periode laporan tidak tersedia." });

        var allPublished = await _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published)
            .ToListAsync();

        List<Transaction> periodTx;
        int year;
        if (mode == ReportModes.Monthly)
        {
            var (y, m) = Labels.ParseMonthKey(periodKey);
            year = y;
            periodTx = allPublished.Where(t => t.TxDate.Year == y && t.TxDate.Month == m).ToList();
        }
        else
        {
            year = int.Parse(periodKey);
            periodTx = allPublished.Where(t => t.TxDate.Year == year).ToList();
        }

        var totalIncome = periodTx.Where(t => t.Type == TxTypes.Income).Sum(t => t.Amount);
        var totalExpense = periodTx.Where(t => t.Type == TxTypes.Expense).Sum(t => t.Amount);
        var closing = period.OpeningBalance + totalIncome - totalExpense;

        var incomeByCategory = BuildCategoryList(periodTx.Where(t => t.Type == TxTypes.Income), totalIncome);
        var expenseByCategory = BuildCategoryList(periodTx.Where(t => t.Type == TxTypes.Expense), totalExpense);

        // Cash-flow rows: monthly periods of the same year, newest first (max 6 for monthly mode)
        var yearPrefix = year.ToString();
        var monthlyPeriods = await _db.ReportPeriods
            .AsNoTracking()
            .Where(r => r.MosqueId == mosque.Id && r.Mode == ReportModes.Monthly
                     && r.PeriodKey.StartsWith(yearPrefix))
            .OrderByDescending(r => r.PeriodKey)
            .ToListAsync();

        var openings = monthlyPeriods.ToDictionary(p => p.PeriodKey, p => p.OpeningBalance);
        var monthKeysInYear = monthlyPeriods.Select(p => p.PeriodKey).ToList();

        if (mode == ReportModes.Monthly)
        {
            monthKeysInYear = monthKeysInYear
                .Where(k => string.CompareOrdinal(k, periodKey) <= 0)
                .Take(6)
                .ToList();
        }

        var cashflow = monthKeysInYear.Select(k =>
        {
            var (ky, km) = Labels.ParseMonthKey(k);
            var rows = allPublished.Where(t => t.TxDate.Year == ky && t.TxDate.Month == km).ToList();
            var inc = rows.Where(t => t.Type == TxTypes.Income).Sum(t => t.Amount);
            var exp = rows.Where(t => t.Type == TxTypes.Expense).Sum(t => t.Amount);
            var opening = openings.TryGetValue(k, out var o) ? o : 0m;
            return new CashflowPointDto(
                k,
                Labels.MonthLong(k),
                Labels.MonthShortOnly(k),
                inc,
                exp,
                opening,
                opening + inc - exp);
        }).ToList();

        var cashflowTitle = BuildCashflowTitle(cashflow, year);
        var sheetTitle = mode == ReportModes.Monthly
            ? $"Laporan Keuangan Bulanan — {Labels.MonthLong(periodKey)}"
            : $"Laporan Keuangan Tahunan — {periodKey}";
        var periodLine = mode == ReportModes.Monthly
            ? $"{mosque.Name}, {mosque.Area} · Periode: {Labels.PeriodRangeLong(periodKey)}"
            : $"{mosque.Name}, {mosque.Area} · Periode: 1 Januari – 31 Desember {year}";

        // Approval of published reports belongs to the Ketua DKM (fallback for legacy data).
        var approver = await _db.Users.AsNoTracking()
            .Where(u => u.MosqueId == mosque.Id && u.Role == Roles.Ketua)
            .OrderBy(u => u.Id)
            .FirstOrDefaultAsync()
            ?? await _db.Users.AsNoTracking()
                .Where(u => u.MosqueId == mosque.Id)
                .OrderBy(u => u.Id)
                .FirstOrDefaultAsync();

        var report = new ReportDto(
            mode,
            periodKey,
            mode == ReportModes.Monthly ? Labels.MonthLong(periodKey) : periodKey,
            sheetTitle,
            periodLine,
            mosque.Name,
            mosque.Area,
            period.OpeningBalance,
            totalIncome,
            totalExpense,
            closing,
            incomeByCategory,
            expenseByCategory,
            cashflow,
            cashflowTitle,
            period.PublishedAt,
            period.DocumentNumber,
            approver?.Name ?? "Pengurus DKM",
            approver?.Role ?? "Bendahara DKM",
            periodTx.Count);

        return Ok(report);
    }

    // ---------------------------------------------------------------- helpers
    /// <summary>
    /// Resolves a public mosque page by slug while enforcing host-based tenancy:
    /// mosque subdomains may only serve their own slug, and the central host serves only the directory.
    /// Local development (tenant inactive) keeps the original multi-mosque behaviour.
    /// </summary>
    private async Task<Mosque?> FindPublicMosqueAsync(string slug)
    {
        if (_tenant.IsCentral) return null;
        if (_tenant.IsMosque && !string.Equals(slug, _tenant.MosqueSlug, StringComparison.Ordinal)) return null;
        return await _db.Mosques.AsNoTracking().FirstOrDefaultAsync(m => m.Slug == slug);
    }

    private ActionResult MosqueNotFound()
    {
        if (_tenant.IsCentral)
            return NotFound(new { message = "Portal masjid tersedia melalui subdomain masing-masing." });
        return NotFound(new { message = "Masjid tidak ditemukan." });
    }

    private static PublicTransactionDto ToPublicTransaction(Transaction t) => new(
        t.Reference,
        t.TxDate,
        t.Description,
        t.Category.Name,
        t.Type,
        t.Amount,
        t.PublicNote,
        t.PublishedAt);

    private static List<CategoryAmountDto> BuildCategoryList(IEnumerable<Transaction> rows, decimal total)
    {
        return rows
            .GroupBy(t => new { t.Category.Name, t.Category.SortOrder })
            .Select(g => new { g.Key.Name, g.Key.SortOrder, Amount = g.Sum(x => x.Amount) })
            .OrderByDescending(x => x.Amount)
            .ThenBy(x => x.SortOrder)
            .Select(x => new CategoryAmountDto(x.Name, x.Amount, Labels.Percent(x.Amount, total)))
            .ToList();
    }

    /// <summary>
    /// Home page shows at most three expense rows: the two largest categories,
    /// with the remaining categories combined into one row (matching the design).
    /// </summary>
    private static List<CategoryAmountDto> GroupExpenseForHome(List<CategoryAmountDto> categories, decimal total)
    {
        if (categories.Count <= 3) return categories;
        var top = categories.Take(2).ToList();
        var rest = categories.Skip(2).ToList();
        var restAmount = rest.Sum(r => r.Amount);
        top.Add(new CategoryAmountDto(
            string.Join(" & ", rest.Select(r => r.Name)),
            restAmount,
            Labels.Percent(restAmount, total)));
        return top;
    }

    private static string BuildCashflowTitle(List<CashflowPointDto> cashflow, int year)
    {
        if (cashflow.Count == 0) return $"Ringkasan Arus Kas Bulanan ({year})";
        if (cashflow.Count == 1) return $"Ringkasan Arus Kas Bulanan ({cashflow[0].ShortLabel} {year})";
        var newest = cashflow.First().ShortLabel;
        var oldest = cashflow.Last().ShortLabel;
        return $"Ringkasan Arus Kas Bulanan ({oldest} – {newest} {year})";
    }
}
