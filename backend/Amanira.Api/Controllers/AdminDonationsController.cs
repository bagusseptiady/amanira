using System.Security.Claims;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>
/// Verifikasi konfirmasi donasi QRIS. Konfirmasi dari jamaah berstatus <c>pending</c>;
/// Bendahara DKM memverifikasi pembayaran (membuat transaksi pemasukan <c>pending</c>) atau
/// menolaknya. Setelah diverifikasi, transaksi masuk antrean persetujuan Ketua DKM.
/// Admin Sistem dapat membaca daftar masjid tertentu serta memverifikasi sebagai fallback.
/// </summary>
[ApiController]
[Route("api/admin/donations")]
[Authorize(Roles = Roles.Bendahara + "," + Roles.Ketua + "," + Roles.AdminSistem)]
public class AdminDonationsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly TenantContext _tenant;

    public AdminDonationsController(AppDbContext db, TenantContext tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    // ---------------------------------------------------------------- list
    [HttpGet]
    public async Task<ActionResult<List<AdminQrisDonationDto>>> List([FromQuery] int? mosqueId)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        int targetId;
        if (user.Role == Roles.AdminSistem)
        {
            if (mosqueId is null or <= 0)
                return BadRequest(new { message = "Pilih masjid terlebih dahulu." });
            targetId = mosqueId.Value;
        }
        else
        {
            if (mosqueId.HasValue && mosqueId.Value != user.MosqueId)
                return StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Anda hanya dapat melihat donasi QRIS masjid Anda sendiri." });
            if (_tenant.IsMosque && _tenant.MosqueId != user.MosqueId)
                return StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Anda tidak memiliki akses ke portal masjid ini." });
            targetId = user.MosqueId;
        }

        var mosque = await _db.Mosques.AsNoTracking().FirstOrDefaultAsync(m => m.Id == targetId);
        if (mosque == null) return NotFound(new { message = "Masjid tidak ditemukan." });

        var rows = await _db.QrisDonations.AsNoTracking()
            .Where(d => d.MosqueId == mosque.Id)
            .OrderByDescending(d => d.CreatedAt)
            .ThenByDescending(d => d.Id)
            .Take(200)
            .ToListAsync();

        var txIds = rows.Where(d => d.TransactionId != null).Select(d => d.TransactionId!.Value).ToList();
        var txs = txIds.Count == 0
            ? new Dictionary<int, (string Reference, string Status)>()
            : await _db.Transactions.AsNoTracking()
                .Where(t => txIds.Contains(t.Id))
                .ToDictionaryAsync(t => t.Id, t => ValueTuple.Create(t.Reference, t.Status));

        var result = rows.Select(d =>
        {
            (string Reference, string Status)? tx = d.TransactionId != null && txs.TryGetValue(d.TransactionId.Value, out var t)
                ? t
                : null;
            return ToDto(d, tx?.Reference, tx?.Status);
        }).ToList();

        return Ok(result);
    }

    // ---------------------------------------------------------------- verify (Bendahara DKM)
    [HttpPost("{id:int}/verify")]
    [Authorize(Roles = Roles.Bendahara + "," + Roles.AdminSistem)]
    public async Task<ActionResult<AdminQrisDonationDto>> Verify(int id)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var donation = await _db.QrisDonations
            .Include(d => d.Mosque)
            .Include(d => d.Transaction)
            .FirstOrDefaultAsync(d => d.Id == id);
        if (donation == null) return NotFound(new { message = "Konfirmasi donasi tidak ditemukan." });

        var accessError = CheckWriteAccess(user, donation);
        if (accessError != null) return accessError;

        // Kompatibilitas data lama: sebelum alur verifikasi Bendahara, konfirmasi publik langsung
        // membuat transaksi pending. Jangan buat transaksi kedua; cukup tandai donasi terverifikasi
        // (atau sudah dipublikasikan bila transaksinya sudah published).
        if (donation.Status == QrisDonationStatuses.Pending && donation.Transaction != null)
        {
            var existingTx = donation.Transaction;
            donation.Status = existingTx.Status == TxStatuses.Published
                ? QrisDonationStatuses.Published
                : QrisDonationStatuses.Verified;
            donation.VerifiedAt = DateTime.UtcNow;
            donation.VerifiedByUserId = user.Id;
            await _db.SaveChangesAsync();
            return Ok(ToDto(donation, existingTx.Reference, existingTx.Status));
        }

        if (donation.Status == QrisDonationStatuses.Verified || donation.Status == QrisDonationStatuses.Published)
            return Conflict(new { message = "Konfirmasi donasi ini sudah diverifikasi." });
        if (donation.Status == QrisDonationStatuses.Rejected)
            return Conflict(new { message = "Konfirmasi donasi ini sudah ditolak." });

        var isSedekah = donation.Purpose.Equals("Sedekah", StringComparison.OrdinalIgnoreCase);
        var categoryName = isSedekah ? "Sedekah" : "Infak Harian";
        var description = isSedekah ? "Sedekah QRIS" : "Infak QRIS";

        var category = await _db.Categories
            .FirstOrDefaultAsync(c => c.Name == categoryName && c.Type == TxTypes.Income)
            ?? await _db.Categories
                .Where(c => c.Type == TxTypes.Income)
                .OrderBy(c => c.SortOrder)
                .FirstOrDefaultAsync();
        if (category == null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { message = "Kategori pemasukan belum tersedia. Silakan hubungi Admin Sistem." });

        // Tanggal transaksi mengikuti tanggal konfirmasi donasi (WIB).
        var txDate = DateOnly.FromDateTime(Labels.ToWibLocal(donation.CreatedAt));
        await ReportPeriods.EnsureMonthlyAsync(_db, donation.MosqueId, txDate);

        var prefix = $"PUB-{txDate:yyyyMMdd}-";
        var existingRefs = await _db.Transactions
            .Where(t => t.MosqueId == donation.MosqueId && t.Reference.StartsWith(prefix))
            .Select(t => t.Reference)
            .ToListAsync();
        var maxSeq = 0;
        foreach (var r in existingRefs)
        {
            var suffix = r[prefix.Length..];
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }
        var reference = $"{prefix}{maxSeq + 1:00}";

        var now = DateTime.UtcNow;
        var tx = new Transaction
        {
            MosqueId = donation.MosqueId,
            Reference = reference,
            TxDate = txDate,
            Description = description,
            CategoryId = category.Id,
            Type = TxTypes.Income,
            Amount = donation.Amount,
            PublicNote = $"Donasi {donation.Purpose} melalui QRIS {donation.Mosque.Name}.",
            InternalNote = donation.Note,
            DonorName = donation.DonorName,
            Status = TxStatuses.Pending,
            CreatedAt = now,
            CreatedByUserId = user.Id
        };
        _db.Transactions.Add(tx);

        donation.Status = QrisDonationStatuses.Verified;
        donation.VerifiedAt = now;
        donation.VerifiedByUserId = user.Id;
        donation.Transaction = tx;

        await _db.SaveChangesAsync();

        return Ok(ToDto(donation, tx.Reference, tx.Status));
    }

    // ---------------------------------------------------------------- reject (Bendahara DKM)
    [HttpPost("{id:int}/reject")]
    [Authorize(Roles = Roles.Bendahara + "," + Roles.AdminSistem)]
    public async Task<ActionResult<AdminQrisDonationDto>> Reject(int id)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var donation = await _db.QrisDonations
            .Include(d => d.Mosque)
            .FirstOrDefaultAsync(d => d.Id == id);
        if (donation == null) return NotFound(new { message = "Konfirmasi donasi tidak ditemukan." });

        var accessError = CheckWriteAccess(user, donation);
        if (accessError != null) return accessError;

        if (donation.Status != QrisDonationStatuses.Pending)
        {
            return Conflict(new
            {
                message = donation.Status == QrisDonationStatuses.Rejected
                    ? "Konfirmasi donasi ini sudah ditolak."
                    : "Konfirmasi donasi ini sudah diverifikasi dan tidak dapat ditolak lagi."
            });
        }

        if (donation.TransactionId != null)
        {
            return Conflict(new
            {
                message = "Konfirmasi donasi ini sudah memiliki transaksi pemasukan pending. " +
                          "Verifikasi donasi agar transaksi tersebut masuk antrean Ketua DKM."
            });
        }

        donation.Status = QrisDonationStatuses.Rejected;
        await _db.SaveChangesAsync();

        return Ok(ToDto(donation, null, null));
    }

    // ---------------------------------------------------------------- helpers
    private async Task<User?> GetCurrentUserAsync()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(idClaim, out var userId)) return null;
        return await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
    }

    private ActionResult? CheckWriteAccess(User user, QrisDonation donation)
    {
        if (user.Role == Roles.AdminSistem)
        {
            if (donation.Mosque.IsDemo)
                return StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Konten portal demo bersifat contoh dan tidak dapat diubah." });
            return null;
        }

        if (_tenant.IsMosque && _tenant.MosqueId != user.MosqueId)
            return StatusCode(StatusCodes.Status403Forbidden,
                new { message = "Anda tidak memiliki akses ke portal masjid ini." });
        if (donation.MosqueId != user.MosqueId)
            return StatusCode(StatusCodes.Status403Forbidden,
                new { message = "Anda hanya dapat memverifikasi donasi QRIS masjid Anda sendiri." });

        return null;
    }

    private static AdminQrisDonationDto ToDto(QrisDonation d, string? txReference, string? txStatus) => new(
        d.Id, d.Reference, d.DonorName, d.Amount, d.Purpose, d.Note, d.Status,
        d.TransactionId, txReference, txStatus, d.CreatedAt, d.VerifiedAt);
}
