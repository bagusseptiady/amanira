using System.Security.Claims;
using System.Text.RegularExpressions;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>
/// System-wide directory management (only for users with the "Admin Sistem" role):
/// adding mosques to the portal and creating pengurus accounts for them.
/// </summary>
[ApiController]
[Route("api/admin")]
[Authorize(Roles = Roles.AdminSistem)]
public class AdminSystemController : ControllerBase
{
    private static readonly Regex EmailPattern = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

    private readonly AppDbContext _db;
    private readonly SubscriptionOptions _subscriptionOptions;
    private readonly PasswordHasher<User> _hasher = new();

    public AdminSystemController(AppDbContext db, SubscriptionOptions subscriptionOptions)
    {
        _db = db;
        _subscriptionOptions = subscriptionOptions;
    }

    // ---------------------------------------------------------------- mosques
    [HttpGet("mosques")]
    public async Task<ActionResult<List<AdminMosqueDto>>> GetMosques()
    {
        var mosques = await _db.Mosques.AsNoTracking()
            .OrderBy(m => m.IsDemo)
            .ThenBy(m => m.Id)
            .ToListAsync();
        return Ok(await BuildAdminMosqueDtosAsync(mosques));
    }

    private async Task<List<AdminMosqueDto>> BuildAdminMosqueDtosAsync(List<Mosque> mosques)
    {
        var userCounts = await _db.Users.AsNoTracking()
            .GroupBy(u => u.MosqueId)
            .Select(g => new { MosqueId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.MosqueId, x => x.Count);

        var txGroups = await _db.Transactions.AsNoTracking()
            .GroupBy(t => new { t.MosqueId, t.Status })
            .Select(g => new { g.Key.MosqueId, g.Key.Status, Count = g.Count() })
            .ToListAsync();

        var monthlyPeriods = await _db.ReportPeriods.AsNoTracking()
            .Where(r => r.Mode == ReportModes.Monthly)
            .ToListAsync();

        var publishedByMonth = await _db.Transactions.AsNoTracking()
            .Where(t => t.Status == TxStatuses.Published)
            .GroupBy(t => new { t.MosqueId, t.TxDate.Year, t.TxDate.Month, t.Type })
            .Select(g => new { g.Key.MosqueId, g.Key.Year, g.Key.Month, g.Key.Type, Amount = g.Sum(t => t.Amount) })
            .ToListAsync();

        var lastPublishedByMosque = await _db.Transactions.AsNoTracking()
            .Where(t => t.Status == TxStatuses.Published && t.PublishedAt != null)
            .GroupBy(t => t.MosqueId)
            .Select(g => new { MosqueId = g.Key, Last = g.Max(t => t.PublishedAt) })
            .ToDictionaryAsync(x => x.MosqueId, x => x.Last);

        var result = new List<AdminMosqueDto>();
        foreach (var m in mosques)
        {
            var total = txGroups.Where(x => x.MosqueId == m.Id).Sum(x => x.Count);
            var published = txGroups.Where(x => x.MosqueId == m.Id && x.Status == TxStatuses.Published).Sum(x => x.Count);
            var pending = txGroups.Where(x => x.MosqueId == m.Id && x.Status == TxStatuses.Pending).Sum(x => x.Count);

            var latest = monthlyPeriods
                .Where(p => p.MosqueId == m.Id)
                .OrderByDescending(p => p.PeriodKey, StringComparer.Ordinal)
                .FirstOrDefault();

            var closing = 0m;
            DateTime? lastPublished = lastPublishedByMosque.TryGetValue(m.Id, out var lp) ? lp : null;
            if (latest != null)
            {
                var (y, mo) = Labels.ParseMonthKey(latest.PeriodKey);
                var inc = publishedByMonth
                    .Where(x => x.MosqueId == m.Id && x.Year == y && x.Month == mo && x.Type == TxTypes.Income)
                    .Sum(x => x.Amount);
                var exp = publishedByMonth
                    .Where(x => x.MosqueId == m.Id && x.Year == y && x.Month == mo && x.Type == TxTypes.Expense)
                    .Sum(x => x.Amount);
                closing = latest.OpeningBalance + inc - exp;
                if (lastPublished == null || lastPublished < latest.PublishedAt) lastPublished = latest.PublishedAt;
            }

            var status = Subscriptions.Evaluate(m, _subscriptionOptions.GraceDays, DateTime.UtcNow);
            result.Add(new AdminMosqueDto(
                m.Id, m.Slug, m.Name, m.Area, m.Address, m.Phone, m.Email, m.Description, m.OfficeHours,
                userCounts.TryGetValue(m.Id, out var uc) ? uc : 0,
                total, published, pending,
                latest?.PeriodKey, closing, lastPublished,
                new SubscriptionStatusDto(
                    status.StateCode, status.IsDemo, status.TrialEndsAt, status.SubscriptionEndsAt,
                    status.GraceEndsAt, status.DaysRemaining, status.IsLocked)));
        }

        return result;
    }

    [HttpPost("mosques")]
    public async Task<ActionResult<AdminMosqueDto>> CreateMosque([FromBody] CreateMosqueRequest req)
    {
        var name = (req.Name ?? "").Trim();
        var area = (req.Area ?? "").Trim();
        var address = (req.Address ?? "").Trim();

        if (name.Length < 3) return BadRequest(new { message = "Nama masjid minimal 3 karakter." });
        if (name.Length > 160) return BadRequest(new { message = "Nama masjid maksimal 160 karakter." });
        if (area.Length < 2) return BadRequest(new { message = "Area atau kecamatan wajib diisi." });
        if (area.Length > 160) return BadRequest(new { message = "Area maksimal 160 karakter." });
        if (address.Length < 5) return BadRequest(new { message = "Alamat lengkap wajib diisi (minimal 5 karakter)." });
        if (address.Length > 300) return BadRequest(new { message = "Alamat maksimal 300 karakter." });

        var phone = Clean(req.Phone);
        if (phone is { Length: > 60 }) return BadRequest(new { message = "Nomor telepon maksimal 60 karakter." });

        var email = Clean(req.Email)?.ToLowerInvariant();
        if (email is { Length: > 160 }) return BadRequest(new { message = "Email maksimal 160 karakter." });
        if (email != null && !EmailPattern.IsMatch(email))
            return BadRequest(new { message = "Format email tidak valid." });

        var description = Clean(req.Description);
        if (description is { Length: > 1500 }) return BadRequest(new { message = "Deskripsi maksimal 1500 karakter." });

        var officeHours = Clean(req.OfficeHours);
        if (officeHours is { Length: > 120 }) return BadRequest(new { message = "Jam operasional maksimal 120 karakter." });

        if (req.OpeningBalance is < 0m)
            return BadRequest(new { message = "Saldo awal tidak boleh negatif." });
        if (req.OpeningBalance is > 999_999_999_999m)
            return BadRequest(new { message = "Saldo awal terlalu besar." });
        var opening = Math.Round(req.OpeningBalance ?? 0m, 0, MidpointRounding.AwayFromZero);

        var allMosques = await _db.Mosques.AsNoTracking()
            .Select(m => new { m.Id, m.Name, m.Slug })
            .ToListAsync();
        if (allMosques.Any(m => string.Equals(m.Name, name, StringComparison.OrdinalIgnoreCase)))
            return Conflict(new { message = "Masjid dengan nama tersebut sudah terdaftar." });

        var now = DateTime.UtcNow;
        var trialDays = await _db.SubscriptionPlans.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.SortOrder)
            .Select(p => (int?)p.TrialDays)
            .FirstOrDefaultAsync() ?? MosqueProvisioning.DefaultTrialDays;

        var mosque = await MosqueProvisioning.CreateAsync(
            _db, name, area, address, phone, email, description, officeHours, opening, trialDays, now);

        var dtos = await BuildAdminMosqueDtosAsync(new List<Mosque> { mosque });
        return Created($"/api/mosques/{mosque.Slug}", dtos[0]);
    }

    [HttpPut("mosques/{id:int}")]
    public async Task<ActionResult<AdminMosqueDto>> UpdateMosque(int id, [FromBody] UpdateMosqueRequest req)
    {
        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == id);
        if (mosque == null) return NotFound(new { message = "Masjid tidak ditemukan." });
        if (mosque.IsDemo)
            return Conflict(new { message = "Masjid demo adalah tenant contoh bawaan dan tidak dapat diubah." });

        var name = (req.Name ?? "").Trim();
        var area = (req.Area ?? "").Trim();
        var address = (req.Address ?? "").Trim();

        if (name.Length < 3) return BadRequest(new { message = "Nama masjid minimal 3 karakter." });
        if (name.Length > 160) return BadRequest(new { message = "Nama masjid maksimal 160 karakter." });
        if (area.Length < 2) return BadRequest(new { message = "Area atau kecamatan wajib diisi." });
        if (area.Length > 160) return BadRequest(new { message = "Area maksimal 160 karakter." });
        if (address.Length < 5) return BadRequest(new { message = "Alamat lengkap wajib diisi (minimal 5 karakter)." });
        if (address.Length > 300) return BadRequest(new { message = "Alamat maksimal 300 karakter." });

        var phone = Clean(req.Phone);
        if (phone is { Length: > 60 }) return BadRequest(new { message = "Nomor telepon maksimal 60 karakter." });

        var email = Clean(req.Email)?.ToLowerInvariant();
        if (email is { Length: > 160 }) return BadRequest(new { message = "Email maksimal 160 karakter." });
        if (email != null && !EmailPattern.IsMatch(email))
            return BadRequest(new { message = "Format email tidak valid." });

        var description = Clean(req.Description);
        if (description is { Length: > 1500 }) return BadRequest(new { message = "Deskripsi maksimal 1500 karakter." });

        var officeHours = Clean(req.OfficeHours);
        if (officeHours is { Length: > 120 }) return BadRequest(new { message = "Jam operasional maksimal 120 karakter." });

        var otherNames = await _db.Mosques.AsNoTracking()
            .Where(m => m.Id != id)
            .Select(m => m.Name)
            .ToListAsync();
        if (otherNames.Any(n => string.Equals(n, name, StringComparison.OrdinalIgnoreCase)))
            return Conflict(new { message = "Masjid dengan nama tersebut sudah terdaftar." });

        // Slug intentionally stays stable so existing public links and saved selections keep working.
        mosque.Name = name;
        mosque.Area = area;
        mosque.Address = address;
        mosque.Phone = phone;
        mosque.Email = email;
        mosque.Description = description ??
            $"{name} adalah masjid di {area}. Pengurus mempublikasikan laporan keuangan masjid melalui portal AMANIRA agar pengelolaan dana dapat dipantau jamaah.";
        mosque.OfficeHours = officeHours;
        await _db.SaveChangesAsync();

        var dtos = await BuildAdminMosqueDtosAsync(new List<Mosque> { mosque });
        return Ok(dtos[0]);
    }

    [HttpDelete("mosques/{id:int}")]
    public async Task<IActionResult> DeleteMosque(int id)
    {
        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == id);
        if (mosque == null) return NotFound(new { message = "Masjid tidak ditemukan." });
        if (mosque.IsDemo)
            return Conflict(new { message = "Masjid demo adalah tenant contoh bawaan dan tidak dapat dihapus." });

        // Deleting a mosque cascades to its accounts. Never allow an Admin Sistem to
        // delete the mosque their own account belongs to (they would lock themselves out).
        var currentUserId = GetCurrentUserId();
        if (currentUserId is int uid && await _db.Users.AnyAsync(u => u.Id == uid && u.MosqueId == id))
            return Conflict(new { message = "Masjid tempat akun Anda terdaftar tidak dapat dihapus." });

        if (!await _db.Mosques.AnyAsync(m => m.Id != id))
            return Conflict(new { message = "Minimal harus ada satu masjid terdaftar di portal." });

        _db.Mosques.Remove(mosque);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ---------------------------------------------------------------- users
    [HttpGet("users")]
    public async Task<ActionResult<List<AdminManagedUserDto>>> GetUsers()
    {
        var users = await _db.Users.AsNoTracking()
            .Include(u => u.Mosque)
            .OrderBy(u => u.Id)
            .ToListAsync();

        return Ok(users.Select(ToManagedUser).ToList());
    }

    [HttpPost("users")]
    public async Task<ActionResult<AdminManagedUserDto>> CreateUser([FromBody] CreateUserRequest req)
    {
        var name = (req.Name ?? "").Trim();
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        var password = req.Password ?? "";

        if (name.Length < 2) return BadRequest(new { message = "Nama lengkap minimal 2 karakter." });
        if (name.Length > 120) return BadRequest(new { message = "Nama lengkap maksimal 120 karakter." });
        if (email.Length == 0 || email.Length > 160 || !EmailPattern.IsMatch(email))
            return BadRequest(new { message = "Format email tidak valid." });
        if (password.Length < 8) return BadRequest(new { message = "Kata sandi minimal 8 karakter." });
        if (password.Length > 100) return BadRequest(new { message = "Kata sandi maksimal 100 karakter." });

        var role = Roles.All.FirstOrDefault(r => string.Equals(r, (req.Role ?? "").Trim(), StringComparison.OrdinalIgnoreCase));
        if (role == null)
            return BadRequest(new { message = $"Peran tidak dikenal. Pilih salah satu: {string.Join(", ", Roles.All)}." });

        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == req.MosqueId);
        if (mosque == null)
            return BadRequest(new { message = "Masjid tidak ditemukan. Pilih masjid yang tersedia." });
        if (mosque.IsDemo)
            return BadRequest(new { message = "Akun demo dikelola otomatis dan tidak dapat ditambahkan melalui menu ini." });

        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == email))
            return Conflict(new { message = "Email tersebut sudah terdaftar. Gunakan email lain." });

        var today = Labels.TodayWib();
        var user = new User
        {
            Name = name,
            Email = email,
            Role = role,
            MosqueId = mosque.Id,
            Mosque = mosque,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = _hasher.HashPassword(user, password);

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        return Created($"/api/admin/users/{user.Id}", ToManagedUser(user));
    }

    [HttpPut("users/{id:int}")]
    public async Task<ActionResult<AdminManagedUserDto>> UpdateUser(int id, [FromBody] UpdateUserRequest req)
    {
        var user = await _db.Users.Include(u => u.Mosque).FirstOrDefaultAsync(u => u.Id == id);
        if (user == null) return NotFound(new { message = "Akun pengguna tidak ditemukan." });
        if (user.Mosque.IsDemo)
            return Conflict(new { message = "Akun demo dikelola otomatis dan tidak dapat diubah." });

        var name = (req.Name ?? "").Trim();
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        var password = req.Password ?? "";

        if (name.Length < 2) return BadRequest(new { message = "Nama lengkap minimal 2 karakter." });
        if (name.Length > 120) return BadRequest(new { message = "Nama lengkap maksimal 120 karakter." });
        if (email.Length == 0 || email.Length > 160 || !EmailPattern.IsMatch(email))
            return BadRequest(new { message = "Format email tidak valid." });
        if (password.Length > 0 && password.Length < 8)
            return BadRequest(new { message = "Kata sandi minimal 8 karakter." });
        if (password.Length > 100) return BadRequest(new { message = "Kata sandi maksimal 100 karakter." });

        var role = Roles.All.FirstOrDefault(r => string.Equals(r, (req.Role ?? "").Trim(), StringComparison.OrdinalIgnoreCase));
        if (role == null)
            return BadRequest(new { message = $"Peran tidak dikenal. Pilih salah satu: {string.Join(", ", Roles.All)}." });

        // Prevent the signed-in Admin Sistem from demoting themselves and locking themselves out.
        if (GetCurrentUserId() == id && !string.Equals(user.Role, role, StringComparison.Ordinal))
            return Conflict(new { message = "Anda tidak dapat mengubah peran akun yang sedang digunakan." });

        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == req.MosqueId);
        if (mosque == null)
            return BadRequest(new { message = "Masjid tidak ditemukan. Pilih masjid yang tersedia." });
        if (mosque.IsDemo)
            return BadRequest(new { message = "Akun demo dikelola otomatis dan tidak dapat dipindahkan ke menu ini." });

        if (await _db.Users.AnyAsync(u => u.Id != id && u.Email.ToLower() == email))
            return Conflict(new { message = "Email tersebut sudah terdaftar. Gunakan email lain." });

        user.Name = name;
        user.Email = email;
        user.Role = role;
        user.MosqueId = mosque.Id;
        user.Mosque = mosque;
        if (password.Length > 0) user.PasswordHash = _hasher.HashPassword(user, password);
        await _db.SaveChangesAsync();

        return Ok(ToManagedUser(user));
    }

    [HttpDelete("users/{id:int}")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        var user = await _db.Users.Include(u => u.Mosque).FirstOrDefaultAsync(u => u.Id == id);
        if (user == null) return NotFound(new { message = "Akun pengguna tidak ditemukan." });
        if (user.Mosque.IsDemo)
            return Conflict(new { message = "Akun demo dikelola otomatis dan tidak dapat dihapus." });
        if (GetCurrentUserId() == id)
            return Conflict(new { message = "Anda tidak dapat menghapus akun yang sedang digunakan." });

        _db.Users.Remove(user);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ---------------------------------------------------------------- helpers
    private int? GetCurrentUserId()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return int.TryParse(idClaim, out var id) ? id : null;
    }

    private static AdminManagedUserDto ToManagedUser(User u) => new(
        u.Id, u.Name, u.Email, u.Role, u.MosqueId, u.Mosque.Name, u.Mosque.Slug, u.Mosque.Area, u.CreatedAt);

    private static string? Clean(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }
}
