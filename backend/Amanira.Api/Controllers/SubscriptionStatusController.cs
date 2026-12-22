using System.Security.Claims;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>Subscription state of the signed-in mosque user (used for banners and panel lock).</summary>
[ApiController]
[Route("api/admin")]
public class SubscriptionStatusController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly SubscriptionOptions _options;

    public SubscriptionStatusController(AppDbContext db, SubscriptionOptions options)
    {
        _db = db;
        _options = options;
    }

    [HttpGet("subscription")]
    [Authorize]
    public async Task<ActionResult<MySubscriptionDto>> GetMySubscription()
    {
        var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(idClaim, out var userId))
            return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        var user = await _db.Users.AsNoTracking().Include(u => u.Mosque).FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            return Unauthorized(new { message = "Sesi tidak valid. Silakan masuk kembali." });

        if (user.Role == Roles.AdminSistem)
        {
            return Ok(new MySubscriptionDto(
                user.MosqueId, user.Mosque.Slug, user.Mosque.Name,
                new SubscriptionStatusDto("admin", false, null, null, null, null, false)));
        }

        var status = Subscriptions.Evaluate(user.Mosque, _options.GraceDays, DateTime.UtcNow);
        return Ok(new MySubscriptionDto(
            user.MosqueId, user.Mosque.Slug, user.Mosque.Name, ToStatusDto(status)));
    }

    internal static SubscriptionStatusDto ToStatusDto(SubscriptionStatus s) => new(
        s.StateCode, s.IsDemo, s.TrialEndsAt, s.SubscriptionEndsAt, s.GraceEndsAt, s.DaysRemaining, s.IsLocked);
}
