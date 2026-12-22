using System.Security.Claims;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

[ApiController]
[Route("api/admin")]
public class AdminController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly TokenService _tokens;
    private readonly TenantContext _tenant;
    private readonly PasswordHasher<User> _hasher = new();

    public AdminController(AppDbContext db, TokenService tokens, TenantContext tenant)
    {
        _db = db;
        _tokens = tokens;
        _tenant = tenant;
    }

    // ---------------------------------------------------------------- auth
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest req)
    {
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        if (email.Length == 0 || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { message = "Email dan kata sandi wajib diisi." });

        var user = await _db.Users.Include(u => u.Mosque).FirstOrDefaultAsync(u => u.Email.ToLower() == email);
        if (user == null)
            return Unauthorized(new { message = "Email atau kata sandi tidak sesuai." });

        var verify = _hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password);
        if (verify == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "Email atau kata sandi tidak sesuai." });

        if (verify == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _hasher.HashPassword(user, req.Password);
            await _db.SaveChangesAsync();
        }

        // Host-based tenancy: central host is for Admin Sistem only; each mosque subdomain
        // only accepts that mosque's Bendahara DKM / Ketua DKM accounts.
        var hostError = ValidateLoginHost(user);
        if (hostError != null) return hostError;

        var (token, expiresAt) = _tokens.CreateToken(user, user.Mosque);
        var dto = ToAdminUser(user);
        return Ok(new LoginResponse(token, expiresAt, dto));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<AdminUserDto>> Me()
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });
        return Ok(ToAdminUser(user));
    }

    // ---------------------------------------------------------------- overview
    [HttpGet("overview")]
    [Authorize]
    public async Task<ActionResult<AdminOverviewDto>> Overview()
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var dto = await BuildOverviewAsync(user);
        if (dto == null) return NotFound(new { message = "Belum ada periode laporan untuk masjid ini." });
        return Ok(dto);
    }

    [HttpGet("categories")]
    [Authorize]
    public async Task<ActionResult<List<AdminCategoryDto>>> Categories()
    {
        var categories = await _db.Categories.AsNoTracking()
            .OrderBy(c => c.SortOrder)
            .Select(c => new AdminCategoryDto(c.Id, c.Name, c.Type))
            .ToListAsync();
        return Ok(categories);
    }

    // ---------------------------------------------------------------- create (Bendahara DKM only)
    [HttpPost("transactions")]
    [Authorize(Roles = Roles.Bendahara)]
    public async Task<ActionResult<AdminTransactionDto>> CreateTransaction([FromBody] CreateTransactionRequest req)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var description = (req.Description ?? "").Trim();
        if (description.Length == 0)
            return BadRequest(new { message = "Keterangan publik wajib diisi." });
        if (description.Length > 200)
            return BadRequest(new { message = "Keterangan publik maksimal 200 karakter." });

        if (req.Type != TxTypes.Income && req.Type != TxTypes.Expense)
            return BadRequest(new { message = "Jenis transaksi tidak dikenal." });

        var category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == req.CategoryId);
        if (category == null)
            return BadRequest(new { message = "Kategori tidak ditemukan." });
        if (category.Type != req.Type)
            return BadRequest(new { message = "Kategori tidak sesuai dengan jenis transaksi." });

        if (req.Amount <= 0)
            return BadRequest(new { message = "Jumlah harus lebih besar dari nol." });
        if (req.Amount > 999_999_999_999m)
            return BadRequest(new { message = "Jumlah terlalu besar." });
        var amount = Math.Round(req.Amount, 0, MidpointRounding.AwayFromZero);

        var today = Labels.TodayWib();
        var txDate = req.TxDate ?? today;
        if (txDate > today)
            return BadRequest(new { message = "Tanggal transaksi tidak boleh melewati hari ini." });

        string? publicNote = string.IsNullOrWhiteSpace(req.PublicNote) ? null : req.PublicNote.Trim();
        if (publicNote != null && publicNote.Length > 1000)
            return BadRequest(new { message = "Catatan publik maksimal 1000 karakter." });

        await ReportPeriods.EnsureMonthlyAsync(_db, user.MosqueId, txDate);

        var prefix = $"PUB-{txDate:yyyyMMdd}-";
        var existingToday = await _db.Transactions
            .Where(t => t.MosqueId == user.MosqueId && t.Reference.StartsWith(prefix))
            .Select(t => t.Reference)
            .ToListAsync();
        var maxSeq = 0;
        foreach (var r in existingToday)
        {
            var suffix = r[prefix.Length..];
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }
        var reference = $"{prefix}{maxSeq + 1:00}";

        var entity = new Transaction
        {
            MosqueId = user.MosqueId,
            Reference = reference,
            TxDate = txDate,
            Description = description,
            CategoryId = category.Id,
            Type = req.Type,
            Amount = amount,
            PublicNote = publicNote,
            Status = TxStatuses.Pending,
            CreatedAt = DateTime.UtcNow,
            CreatedByUserId = user.Id
        };
        _db.Transactions.Add(entity);
        await _db.SaveChangesAsync();

        entity.Category = category;
        return CreatedAtAction(nameof(Overview), new { id = entity.Id }, ToAdminTransaction(entity));
    }

    // ---------------------------------------------------------------- approve / publish (Ketua DKM only)
    [HttpPost("transactions/{id:int}/approve")]
    [Authorize(Roles = Roles.Ketua)]
    public async Task<ActionResult<ApproveResponse>> Approve(int id)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var entity = await _db.Transactions
            .Include(t => t.Category)
            .FirstOrDefaultAsync(t => t.Id == id && t.MosqueId == user.MosqueId);
        if (entity == null) return NotFound(new { message = "Transaksi tidak ditemukan." });
        if (entity.Status == TxStatuses.Published)
            return Conflict(new { message = "Transaksi ini sudah dipublikasikan." });

        await ReportPeriods.EnsureMonthlyAsync(_db, user.MosqueId, entity.TxDate);

        entity.Status = TxStatuses.Published;
        entity.PublishedAt = DateTime.UtcNow;
        entity.PublishedByUserId = user.Id;

        // Donasi QRIS yang sudah diverifikasi Bendahara DKM otomatis ditandai "published"
        // setelah Ketua DKM menyetujui & mempublikasikan transaksi pemasukannya.
        var qrisDonation = await _db.QrisDonations
            .FirstOrDefaultAsync(d => d.TransactionId == entity.Id && d.MosqueId == user.MosqueId);
        if (qrisDonation != null &&
            qrisDonation.Status is QrisDonationStatuses.Verified or QrisDonationStatuses.Pending)
        {
            qrisDonation.Status = QrisDonationStatuses.Published;
            qrisDonation.VerifiedAt ??= DateTime.UtcNow;
            qrisDonation.VerifiedByUserId ??= user.Id;
        }

        await _db.SaveChangesAsync();

        var updated = await BuildOverviewAsync(user);
        if (updated == null) return NotFound(new { message = "Belum ada periode laporan untuk masjid ini." });

        return Ok(new ApproveResponse(
            ToAdminTransaction(entity),
            updated.PendingCount,
            updated.PublishedThisMonthCount,
            updated.ClosingBalance,
            updated.LastPublishedAt,
            updated.PeriodKey,
            updated.PeriodLabel));
    }

    // ---------------------------------------------------------------- helpers
    private ActionResult? ValidateLoginHost(User user)
    {
        // Keep cross-tenant errors generic so they do not reveal which mosque owns an email.
        if (_tenant.IsMosque)
        {
            if (user.Role == Roles.AdminSistem)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    message = "Akun Admin Sistem hanya dapat masuk melalui portal utama AMANIRA."
                });
            }
            if (user.MosqueId != _tenant.MosqueId)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    message = "Akun ini bukan pengurus masjid di alamat portal ini. Silakan masuk melalui subdomain masjid Anda."
                });
            }
        }
        else if (_tenant.IsCentral && user.Role != Roles.AdminSistem)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                message = "Akun pengurus masjid hanya dapat masuk melalui subdomain masjid masing-masing."
            });
        }
        return null;
    }

    private async Task<User?> GetCurrentUserAsync()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(idClaim, out var userId)) return null;
        return await _db.Users.Include(u => u.Mosque).FirstOrDefaultAsync(u => u.Id == userId);
    }

    private static AdminUserDto ToAdminUser(User user) => new(
        user.Id, user.Name, user.Email, user.Role,
        user.Mosque.Slug, user.Mosque.Name, user.Mosque.Area);

    private static AdminTransactionDto ToAdminTransaction(Transaction t) => new(
        t.Id, t.Reference, t.TxDate, t.Description, t.CategoryId, t.Category.Name, t.Type,
        t.Amount, t.PublicNote, t.InternalNote, t.DonorName, t.Status, t.CreatedAt, t.PublishedAt);

    private async Task<AdminOverviewDto?> BuildOverviewAsync(User user)
    {
        var mosque = user.Mosque;

        var period = await _db.ReportPeriods
            .AsNoTracking()
            .Where(r => r.MosqueId == mosque.Id && r.Mode == ReportModes.Monthly)
            .OrderByDescending(r => r.PeriodKey)
            .FirstOrDefaultAsync();
        if (period == null) return null;

        var (y, m) = Labels.ParseMonthKey(period.PeriodKey);
        var publishedMonthQuery = _db.Transactions
            .AsNoTracking()
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published
                     && t.TxDate.Year == y && t.TxDate.Month == m);

        var income = await publishedMonthQuery.Where(t => t.Type == TxTypes.Income).SumAsync(t => (decimal?)t.Amount) ?? 0m;
        var expense = await publishedMonthQuery.Where(t => t.Type == TxTypes.Expense).SumAsync(t => (decimal?)t.Amount) ?? 0m;
        var publishedCount = await publishedMonthQuery.CountAsync();
        var closing = period.OpeningBalance + income - expense;

        var pending = await _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Pending)
            .OrderByDescending(t => t.TxDate)
            .ThenBy(t => t.Id)
            .ToListAsync();

        var recentPublished = await _db.Transactions
            .AsNoTracking()
            .Include(t => t.Category)
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published
                     && t.TxDate.Year == y && t.TxDate.Month == m)
            .OrderByDescending(t => t.TxDate)
            .ThenByDescending(t => t.Id)
            .Take(12)
            .ToListAsync();

        var categories = await _db.Categories.AsNoTracking()
            .OrderBy(c => c.SortOrder)
            .Select(c => new AdminCategoryDto(c.Id, c.Name, c.Type))
            .ToListAsync();

        var lastPublished = await _db.Transactions.AsNoTracking()
            .Where(t => t.MosqueId == mosque.Id && t.Status == TxStatuses.Published && t.PublishedAt != null)
            .MaxAsync(t => (DateTime?)t.PublishedAt);
        if (lastPublished == null || lastPublished < period.PublishedAt)
            lastPublished = period.PublishedAt;

        return new AdminOverviewDto(
            new MosqueSummaryDto(mosque.Slug, mosque.Name, mosque.Area),
            ToAdminUser(user),
            pending.Count,
            publishedCount,
            closing,
            period.PeriodKey,
            Labels.MonthLong(period.PeriodKey),
            pending.Select(ToAdminTransaction).ToList(),
            recentPublished.Select(ToAdminTransaction).ToList(),
            lastPublished,
            categories);
    }

}
