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
/// Pengelolaan konten portal publik: banner pengumuman, galeri/foto sampul masjid, dan QRIS
/// sedekah/infak. Dapat diakses oleh Ketua DKM (masjid sendiri) dan Admin Sistem (memilih masjid
/// lewat query <c>mosqueId</c>). Bendahara DKM tidak memiliki akses ke menu ini, dan tenant demo
/// bersifat baca-saja.
/// </summary>
[ApiController]
[Route("api/admin/content")]
[Authorize(Roles = Roles.Ketua + "," + Roles.AdminSistem)]
public class AdminContentController : ControllerBase
{
    private const int MaxBanners = 8;
    private const int MaxPhotos = 24;
    private const long MaxRequestBytes = 8 * 1024 * 1024;

    private readonly AppDbContext _db;
    private readonly TenantContext _tenant;
    private readonly MediaStorage _media;

    public AdminContentController(AppDbContext db, TenantContext tenant, MediaStorage media)
    {
        _db = db;
        _tenant = tenant;
        _media = media;
    }

    // ---------------------------------------------------------------- read all content
    [HttpGet]
    public async Task<ActionResult<AdminPortalContentDto>> Get([FromQuery] int? mosqueId)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: false);
        if (error != null) return error;
        return Ok(await BuildContentAsync(target!.Mosque));
    }

    // ---------------------------------------------------------------- announcement banners
    [HttpPost("banners")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<AdminAnnouncementDto>> CreateBanner(
        [FromQuery] int? mosqueId,
        [FromForm] string? title,
        [FromForm] string? subtitle,
        [FromForm] string? linkUrl,
        [FromForm] bool? isActive,
        IFormFile? image,
        CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var titleError = ValidateBannerFields(title, subtitle, linkUrl,
            out var cleanTitle, out var cleanSubtitle, out var cleanLink);
        if (titleError != null) return titleError;

        if (await _db.Announcements.CountAsync(a => a.MosqueId == mosque.Id, ct) >= MaxBanners)
            return BadRequest(new { message = $"Maksimal {MaxBanners} banner pengumuman untuk satu masjid." });

        string imageUrl;
        try
        {
            imageUrl = await _media.SaveImageAsync(image, mosque.Id, "banner", ct);
        }
        catch (MediaException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        var sort = (await _db.Announcements
            .Where(a => a.MosqueId == mosque.Id)
            .MaxAsync(a => (int?)a.SortOrder, ct) ?? 0) + 1;

        var entity = new Announcement
        {
            MosqueId = mosque.Id,
            Title = cleanTitle,
            Subtitle = cleanSubtitle,
            LinkUrl = cleanLink,
            ImageUrl = imageUrl,
            IsActive = isActive ?? true,
            SortOrder = sort,
            CreatedAt = DateTime.UtcNow,
            CreatedByUserId = target.User.Id
        };
        _db.Announcements.Add(entity);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            _media.DeleteIfOwned(imageUrl);
            throw;
        }

        return CreatedAtAction(nameof(Get), new { mosqueId = mosque.Id }, ToAdminAnnouncement(entity));
    }

    [HttpPut("banners/{id:int}")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<AdminAnnouncementDto>> UpdateBanner(
        int id,
        [FromQuery] int? mosqueId,
        [FromForm] string? title,
        [FromForm] string? subtitle,
        [FromForm] string? linkUrl,
        [FromForm] bool? isActive,
        IFormFile? image,
        CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var entity = await _db.Announcements
            .FirstOrDefaultAsync(a => a.Id == id && a.MosqueId == mosque.Id, ct);
        if (entity == null) return NotFound(new { message = "Banner pengumuman tidak ditemukan." });

        var fieldError = ValidateBannerFields(title, subtitle, linkUrl,
            out var cleanTitle, out var cleanSubtitle, out var cleanLink);
        if (fieldError != null) return fieldError;

        string? oldImageUrl = null;
        if (image != null && image.Length > 0)
        {
            string newUrl;
            try
            {
                newUrl = await _media.SaveImageAsync(image, mosque.Id, "banner", ct);
            }
            catch (MediaException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            oldImageUrl = entity.ImageUrl;
            entity.ImageUrl = newUrl;
        }

        entity.Title = cleanTitle;
        entity.Subtitle = cleanSubtitle;
        entity.LinkUrl = cleanLink;
        if (isActive.HasValue) entity.IsActive = isActive.Value;
        entity.UpdatedAt = DateTime.UtcNow;

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            if (oldImageUrl != null) _media.DeleteIfOwned(entity.ImageUrl);
            throw;
        }

        if (oldImageUrl != null) _media.DeleteIfOwned(oldImageUrl);
        return Ok(ToAdminAnnouncement(entity));
    }

    [HttpDelete("banners/{id:int}")]
    public async Task<IActionResult> DeleteBanner(int id, [FromQuery] int? mosqueId, CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var entity = await _db.Announcements
            .FirstOrDefaultAsync(a => a.Id == id && a.MosqueId == mosque.Id, ct);
        if (entity == null) return NotFound(new { message = "Banner pengumuman tidak ditemukan." });

        var imageUrl = entity.ImageUrl;
        _db.Announcements.Remove(entity);
        await _db.SaveChangesAsync(ct);
        _media.DeleteIfOwned(imageUrl);
        return NoContent();
    }

    // ---------------------------------------------------------------- mosque photo gallery / cover
    [HttpPost("photos")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<AdminPhotoDto>> CreatePhoto(
        [FromQuery] int? mosqueId,
        [FromForm] string? caption,
        [FromForm] bool? isCover,
        IFormFile? image,
        CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var cleanCaption = Clean(caption);
        if (cleanCaption is { Length: > 200 })
            return BadRequest(new { message = "Keterangan foto maksimal 200 karakter." });

        var existing = await _db.MosquePhotos
            .Where(p => p.MosqueId == mosque.Id)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync(ct);
        if (existing.Count >= MaxPhotos)
            return BadRequest(new { message = $"Maksimal {MaxPhotos} foto untuk satu masjid." });

        string imageUrl;
        try
        {
            imageUrl = await _media.SaveImageAsync(image, mosque.Id, "foto", ct);
        }
        catch (MediaException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        var makeCover = existing.Count == 0 || isCover == true;
        if (makeCover)
        {
            foreach (var p in existing) p.IsCover = false;
        }

        var entity = new MosquePhoto
        {
            MosqueId = mosque.Id,
            ImageUrl = imageUrl,
            Caption = cleanCaption,
            IsCover = makeCover,
            SortOrder = (existing.Count == 0 ? 0 : existing.Max(p => p.SortOrder)) + 1,
            CreatedAt = DateTime.UtcNow,
            CreatedByUserId = target.User.Id
        };
        _db.MosquePhotos.Add(entity);
        if (makeCover) mosque.ImageUrl = imageUrl;

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            _media.DeleteIfOwned(imageUrl);
            throw;
        }

        return Ok(ToAdminPhoto(entity));
    }

    [HttpPut("photos/{id:int}")]
    public async Task<ActionResult<AdminPhotoDto>> UpdatePhoto(
        int id, [FromQuery] int? mosqueId, [FromBody] UpdatePhotoRequest req, CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var photos = await _db.MosquePhotos
            .Where(p => p.MosqueId == mosque.Id)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync(ct);
        var entity = photos.FirstOrDefault(p => p.Id == id);
        if (entity == null) return NotFound(new { message = "Foto masjid tidak ditemukan." });

        var cleanCaption = Clean(req.Caption);
        if (cleanCaption is { Length: > 200 })
            return BadRequest(new { message = "Keterangan foto maksimal 200 karakter." });
        entity.Caption = cleanCaption;

        if (req.IsCover && !entity.IsCover)
        {
            foreach (var p in photos) p.IsCover = false;
            entity.IsCover = true;
            mosque.ImageUrl = entity.ImageUrl;
        }
        else if (!req.IsCover && entity.IsCover)
        {
            entity.IsCover = false;
            var next = photos.FirstOrDefault(p => p.Id != entity.Id && p.IsCover)
                       ?? photos.FirstOrDefault(p => p.Id != entity.Id);
            if (next != null)
            {
                next.IsCover = true;
                mosque.ImageUrl = next.ImageUrl;
            }
            else
            {
                mosque.ImageUrl = null;
            }
        }

        await _db.SaveChangesAsync(ct);
        return Ok(ToAdminPhoto(entity));
    }

    [HttpDelete("photos/{id:int}")]
    public async Task<IActionResult> DeletePhoto(int id, [FromQuery] int? mosqueId, CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var photos = await _db.MosquePhotos
            .Where(p => p.MosqueId == mosque.Id)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync(ct);
        var entity = photos.FirstOrDefault(p => p.Id == id);
        if (entity == null) return NotFound(new { message = "Foto masjid tidak ditemukan." });

        if (entity.IsCover)
        {
            var next = photos.FirstOrDefault(p => p.Id != entity.Id);
            if (next != null)
            {
                next.IsCover = true;
                mosque.ImageUrl = next.ImageUrl;
            }
            else
            {
                mosque.ImageUrl = null;
            }
        }

        var imageUrl = entity.ImageUrl;
        _db.MosquePhotos.Remove(entity);
        await _db.SaveChangesAsync(ct);
        _media.DeleteIfOwned(imageUrl);
        return NoContent();
    }

    // ---------------------------------------------------------------- QRIS sedekah / infak
    [HttpPut("qris")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<AdminQrisDto>> UpdateQris(
        [FromQuery] int? mosqueId,
        [FromForm] string? merchantName,
        IFormFile? image,
        CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var cleanMerchant = Clean(merchantName);
        if (cleanMerchant is { Length: > 120 })
            return BadRequest(new { message = "Nama merchant QRIS maksimal 120 karakter." });

        string? oldUrl = null;
        if (image != null && image.Length > 0)
        {
            string newUrl;
            try
            {
                newUrl = await _media.SaveImageAsync(image, mosque.Id, "qris", ct);
            }
            catch (MediaException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            oldUrl = mosque.QrisImageUrl;
            mosque.QrisImageUrl = newUrl;
        }
        else if (string.IsNullOrWhiteSpace(mosque.QrisImageUrl))
        {
            return BadRequest(new { message = "Pilih gambar QRIS terlebih dahulu." });
        }

        mosque.QrisMerchantName = cleanMerchant;
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            if (oldUrl != null) _media.DeleteIfOwned(mosque.QrisImageUrl);
            throw;
        }

        if (oldUrl != null && !string.Equals(oldUrl, mosque.QrisImageUrl, StringComparison.Ordinal))
            _media.DeleteIfOwned(oldUrl);

        return Ok(new AdminQrisDto(mosque.QrisImageUrl, mosque.QrisMerchantName));
    }

    [HttpDelete("qris")]
    public async Task<IActionResult> DeleteQris([FromQuery] int? mosqueId, CancellationToken ct)
    {
        var (target, error) = await ResolveAsync(mosqueId, write: true);
        if (error != null) return error;
        var mosque = target!.Mosque;

        var oldUrl = mosque.QrisImageUrl;
        mosque.QrisImageUrl = null;
        mosque.QrisMerchantName = null;
        await _db.SaveChangesAsync(ct);
        _media.DeleteIfOwned(oldUrl);
        return NoContent();
    }

    // ---------------------------------------------------------------- helpers
    private async Task<(Target? Target, ActionResult? Error)> ResolveAsync(int? mosqueId, bool write)
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(idClaim, out var userId))
            return (null, Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." }));

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            return (null, Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." }));

        int targetId;
        if (user.Role == Roles.AdminSistem)
        {
            if (mosqueId is null or <= 0)
                return (null, BadRequest(new { message = "Pilih masjid terlebih dahulu." }));
            targetId = mosqueId.Value;
        }
        else
        {
            if (mosqueId.HasValue && mosqueId.Value != user.MosqueId)
                return (null, StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Anda hanya dapat mengelola konten portal masjid Anda sendiri." }));
            if (_tenant.IsMosque && _tenant.MosqueId != user.MosqueId)
                return (null, StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Anda tidak memiliki akses ke portal masjid ini." }));
            targetId = user.MosqueId;
        }

        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == targetId);
        if (mosque == null) return (null, NotFound(new { message = "Masjid tidak ditemukan." }));

        if (mosque.IsDemo)
        {
            if (user.Role == Roles.AdminSistem || write)
                return (null, StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Konten portal demo bersifat contoh dan tidak dapat diubah." }));
        }

        return (new Target(user, mosque), null);
    }

    private async Task<AdminPortalContentDto> BuildContentAsync(Mosque mosque)
    {
        var announcements = await _db.Announcements.AsNoTracking()
            .Where(a => a.MosqueId == mosque.Id)
            .OrderBy(a => a.SortOrder)
            .ThenBy(a => a.Id)
            .ToListAsync();

        var photos = await _db.MosquePhotos.AsNoTracking()
            .Where(p => p.MosqueId == mosque.Id)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync();

        var donations = await _db.QrisDonations.AsNoTracking()
            .Where(d => d.MosqueId == mosque.Id)
            .OrderByDescending(d => d.CreatedAt)
            .ThenByDescending(d => d.Id)
            .Take(100)
            .Select(d => new AdminQrisDonationDto(
                d.Id, d.Reference, d.DonorName, d.Amount, d.Purpose, d.Note, d.Status,
                d.TransactionId,
                d.Transaction != null ? d.Transaction.Reference : null,
                d.Transaction != null ? d.Transaction.Status : null,
                d.CreatedAt, d.VerifiedAt))
            .ToListAsync();

        return new AdminPortalContentDto(
            mosque.Id, mosque.Slug, mosque.Name, mosque.IsDemo,
            announcements.Select(ToAdminAnnouncement).ToList(),
            photos.Select(ToAdminPhoto).ToList(),
            new AdminQrisDto(mosque.QrisImageUrl, mosque.QrisMerchantName),
            donations);
    }

    private ActionResult? ValidateBannerFields(
        string? title, string? subtitle, string? linkUrl,
        out string cleanTitle, out string? cleanSubtitle, out string? cleanLink)
    {
        cleanTitle = (title ?? "").Trim();
        cleanSubtitle = Clean(subtitle);
        cleanLink = null;

        if (cleanTitle.Length < 3 || cleanTitle.Length > 120)
            return BadRequest(new { message = "Judul banner harus 3–120 karakter." });
        if (cleanSubtitle is { Length: > 240 })
            return BadRequest(new { message = "Subjudul banner maksimal 240 karakter." });

        var rawLink = Clean(linkUrl);
        if (rawLink != null)
        {
            if (rawLink.Length > 300)
                return BadRequest(new { message = "Tautan banner maksimal 300 karakter." });

            if (rawLink.StartsWith('/'))
            {
                if (rawLink.StartsWith("//", StringComparison.Ordinal) || rawLink.Any(char.IsWhiteSpace))
                    return BadRequest(new { message = "Tautan banner tidak valid. Gunakan alamat /halaman atau https://…" });
                cleanLink = rawLink;
            }
            else if (Uri.TryCreate(rawLink, UriKind.Absolute, out var uri)
                     && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
            {
                cleanLink = rawLink;
            }
            else
            {
                return BadRequest(new { message = "Tautan banner harus diawali / untuk halaman portal atau https:// untuk situs luar." });
            }
        }

        return null;
    }

    private static string? Clean(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    private static AdminAnnouncementDto ToAdminAnnouncement(Announcement a) => new(
        a.Id, a.Title, a.Subtitle, a.ImageUrl, a.LinkUrl, a.IsActive, a.SortOrder, a.CreatedAt);

    private static AdminPhotoDto ToAdminPhoto(MosquePhoto p) => new(
        p.Id, p.ImageUrl, p.Caption, p.IsCover, p.SortOrder, p.CreatedAt);

    private sealed record Target(User User, Mosque Mosque);
}
