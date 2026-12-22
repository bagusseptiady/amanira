using System.Security.Cryptography;
using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>
/// Public subscription information and order form for the central landing page (amanira.id).
/// Not served on mosque subdomains.
/// </summary>
[ApiController]
[Route("api/subscription")]
public class SubscriptionController : ControllerBase
{
    private static readonly System.Text.RegularExpressions.Regex EmailPattern =
        new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", System.Text.RegularExpressions.RegexOptions.Compiled);

    private const string OrderAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly AppDbContext _db;
    private readonly TenantContext _tenant;
    private readonly SubscriptionOptions _options;

    public SubscriptionController(AppDbContext db, TenantContext tenant, SubscriptionOptions options)
    {
        _db = db;
        _tenant = tenant;
        _options = options;
    }

    [HttpGet("plans")]
    public async Task<ActionResult<SubscriptionPublicDto>> GetPlans()
    {
        if (_tenant.IsMosque)
            return NotFound(new { message = "Halaman langganan hanya tersedia di portal utama AMANIRA." });

        var plans = await _db.SubscriptionPlans.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync();

        var demo = await _db.Mosques.AsNoTracking()
            .Where(m => m.Slug == _options.DemoMosqueSlug && m.IsDemo)
            .Select(m => new { m.Slug, m.Name })
            .FirstOrDefaultAsync();

        return Ok(new SubscriptionPublicDto(
            plans.Select(p => new SubscriptionPlanDto(
                p.Id, p.Code, p.Name, p.Tagline, p.MonthlyPrice, p.YearlyPrice, p.TrialDays,
                p.Features.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList()
            )).ToList(),
            PaymentDto(),
            new DemoInfoDto(demo != null, demo?.Slug ?? _options.DemoMosqueSlug, demo?.Name)));
    }

    [HttpPost("orders")]
    [EnableRateLimiting("order")]
    public async Task<ActionResult<SubscriptionOrderPublicDto>> CreateOrder([FromBody] CreateSubscriptionOrderRequest req)
    {
        if (_tenant.IsMosque)
            return NotFound(new { message = "Formulir langganan hanya tersedia di portal utama AMANIRA." });

        var mosqueName = (req.MosqueName ?? "").Trim();
        var area = (req.Area ?? "").Trim();
        var address = (req.Address ?? "").Trim();
        var contactName = (req.ContactName ?? "").Trim();
        var email = (req.ContactEmail ?? "").Trim().ToLowerInvariant();
        var phone = (req.ContactPhone ?? "").Trim();

        if (mosqueName.Length < 3 || mosqueName.Length > 160)
            return BadRequest(new { message = "Nama masjid harus 3–160 karakter." });
        if (area.Length < 2 || area.Length > 160)
            return BadRequest(new { message = "Area atau kecamatan wajib diisi (2–160 karakter)." });
        if (address.Length < 5 || address.Length > 300)
            return BadRequest(new { message = "Alamat lengkap wajib diisi (5–300 karakter)." });
        if (contactName.Length < 2 || contactName.Length > 120)
            return BadRequest(new { message = "Nama narahubung harus 2–120 karakter." });
        if (email.Length == 0 || email.Length > 160 || !EmailPattern.IsMatch(email))
            return BadRequest(new { message = "Format email narahubung tidak valid." });
        if (phone.Length < 8 || phone.Length > 60 || phone.Count(char.IsDigit) < 8)
            return BadRequest(new { message = "Nomor WhatsApp/telepon minimal 8 digit dan maksimal 60 karakter." });

        var cycle = BillingCycles.Normalize(req.BillingCycle);
        if (cycle.Length == 0)
            return BadRequest(new { message = "Pilih siklus langganan bulanan atau tahunan." });

        string? notes = string.IsNullOrWhiteSpace(req.Notes) ? null : req.Notes.Trim();
        if (notes is { Length: > 1000 })
            return BadRequest(new { message = "Catatan maksimal 1000 karakter." });

        var plans = await _db.SubscriptionPlans.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.SortOrder)
            .ThenBy(p => p.Id)
            .ToListAsync();
        if (plans.Count == 0)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { message = "Paket langganan belum tersedia. Silakan hubungi Admin AMANIRA." });

        var planCode = (req.PlanCode ?? "").Trim();
        var plan = planCode.Length > 0
            ? plans.FirstOrDefault(p => string.Equals(p.Code, planCode, StringComparison.OrdinalIgnoreCase))
            : plans[0];
        if (plan == null)
            return BadRequest(new { message = "Paket langganan tidak ditemukan." });

        var now = DateTime.UtcNow;
        var duplicate = await _db.SubscriptionOrders.AnyAsync(o =>
            o.ContactEmail == email &&
            o.MosqueName.ToLower() == mosqueName.ToLower() &&
            (o.Status == OrderStatuses.Pending || o.Status == OrderStatuses.Contacted) &&
            o.CreatedAt > now.AddDays(-7));
        if (duplicate)
            return Conflict(new { message = "Permintaan langganan untuk masjid ini masih diproses. Tim AMANIRA akan menghubungi Anda." });

        var today = Labels.TodayWib();
        string orderNumber;
        do
        {
            orderNumber = $"ORD-{today.Year}{today.Month:00}{today.Day:00}-{RandomToken(4)}";
        } while (await _db.SubscriptionOrders.AnyAsync(o => o.OrderNumber == orderNumber));

        var amount = cycle == BillingCycles.Yearly ? plan.YearlyPrice : plan.MonthlyPrice;
        var order = new SubscriptionOrder
        {
            OrderNumber = orderNumber,
            PlanId = plan.Id,
            MosqueName = mosqueName,
            Area = area,
            Address = address,
            ContactName = contactName,
            ContactEmail = email,
            ContactPhone = phone,
            BillingCycle = cycle,
            Amount = amount,
            Notes = notes,
            Status = OrderStatuses.Pending,
            CreatedAt = now,
            UpdatedAt = now
        };
        _db.SubscriptionOrders.Add(order);
        await _db.SaveChangesAsync();

        var dto = new SubscriptionOrderPublicDto(
            order.OrderNumber, plan.Name, order.MosqueName, order.BillingCycle,
            BillingCycles.Label(order.BillingCycle), order.Amount, order.Status, order.CreatedAt, PaymentDto());
        return Created($"/api/subscription/orders/{order.OrderNumber}", dto);
    }

    private PaymentInfoDto PaymentDto() => new(
        _options.BankName,
        _options.BankAccountNumber,
        _options.BankAccountHolder,
        _options.ContactEmail,
        _options.ContactWhatsApp,
        _options.WhatsAppUrl,
        _options.GraceDays);

    private static string RandomToken(int length)
    {
        var chars = new char[length];
        for (var i = 0; i < length; i++)
            chars[i] = OrderAlphabet[RandomNumberGenerator.GetInt32(OrderAlphabet.Length)];
        return new string(chars);
    }
}
