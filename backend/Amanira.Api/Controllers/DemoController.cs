using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>
/// Passwordless login for the public read-only demo tenant. Only accounts of the mosque
/// flagged IsDemo can sign in here; the middleware keeps demo sessions view-only.
/// </summary>
[ApiController]
[Route("api/demo")]
public class DemoController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly TokenService _tokens;
    private readonly TenantContext _tenant;
    private readonly SubscriptionOptions _options;

    public DemoController(AppDbContext db, TokenService tokens, TenantContext tenant, SubscriptionOptions options)
    {
        _db = db;
        _tokens = tokens;
        _tenant = tenant;
        _options = options;
    }

    [HttpPost("login")]
    [EnableRateLimiting("demo")]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] DemoLoginRequest req)
    {
        var role = NormalizeRole(req.Role);
        if (role == null)
            return BadRequest(new { message = "Pilih peran demo Bendahara DKM atau Ketua DKM." });

        if (_tenant.Info.Kind == TenantKind.Central)
            return NotFound(new { message = "Akses demo tersedia melalui portal demo masjid." });

        Mosque? mosque;
        if (_tenant.Info.Kind == TenantKind.Mosque)
        {
            mosque = await _db.Mosques.AsNoTracking().FirstOrDefaultAsync(m => m.Id == _tenant.MosqueId);
            if (mosque == null || !mosque.IsDemo)
                return NotFound(new { message = "Akses demo hanya tersedia di portal demo." });
        }
        else
        {
            // Local development (tenant enforcement off): resolve the demo mosque by slug.
            var slug = string.IsNullOrWhiteSpace(req.MosqueSlug)
                ? _options.DemoMosqueSlug
                : Slugs.Slugify(req.MosqueSlug);
            mosque = await _db.Mosques.AsNoTracking().FirstOrDefaultAsync(m => m.Slug == slug && m.IsDemo);
            if (mosque == null)
                return NotFound(new { message = "Portal demo belum tersedia di lingkungan ini." });
        }

        var user = await _db.Users.AsNoTracking()
            .Where(u => u.MosqueId == mosque.Id && u.Role == role)
            .OrderBy(u => u.Id)
            .FirstOrDefaultAsync();
        if (user == null)
            return NotFound(new { message = "Akun demo untuk peran tersebut belum tersedia." });

        var (token, expiresAt) = _tokens.CreateToken(user, mosque);
        var dto = new AdminUserDto(user.Id, user.Name, user.Email, user.Role, mosque.Slug, mosque.Name, mosque.Area);
        return Ok(new LoginResponse(token, expiresAt, dto));
    }

    private static string? NormalizeRole(string? value)
    {
        var v = (value ?? "").Trim().ToLowerInvariant();
        if (v is "bendahara" or "bendahara dkm") return Roles.Bendahara;
        if (v is "ketua" or "ketua dkm") return Roles.Ketua;
        return null;
    }
}
