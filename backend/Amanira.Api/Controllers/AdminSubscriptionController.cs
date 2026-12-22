using Amanira.Api.Data;
using Amanira.Api.Dtos;
using Amanira.Api.Models;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Controllers;

/// <summary>Admin Sistem: subscription order processing, activation, and manual extensions.</summary>
[ApiController]
[Route("api/admin")]
[Authorize(Roles = Roles.AdminSistem)]
public class AdminSubscriptionController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly SubscriptionOptions _options;

    public AdminSubscriptionController(AppDbContext db, SubscriptionOptions options)
    {
        _db = db;
        _options = options;
    }

    // ---------------------------------------------------------------- orders
    [HttpGet("subscription/orders")]
    public async Task<ActionResult<List<SubscriptionOrderDto>>> GetOrders([FromQuery] string? status)
    {
        var query = _db.SubscriptionOrders.AsNoTracking()
            .Include(o => o.Plan)
            .Include(o => o.ActivatedMosque)
            .AsQueryable();

        var filter = (status ?? "").Trim().ToLowerInvariant();
        if (filter.Length > 0)
        {
            if (!OrderStatuses.All.Contains(filter))
                return BadRequest(new { message = "Status order tidak dikenal." });
            query = query.Where(o => o.Status == filter);
        }

        var rows = await query
            .OrderByDescending(o => o.CreatedAt)
            .ThenByDescending(o => o.Id)
            .ToListAsync();
        return Ok(rows.Select(ToDto).ToList());
    }

    [HttpGet("subscription/orders/{id:int}")]
    public async Task<ActionResult<SubscriptionOrderDto>> GetOrder(int id)
    {
        var order = await LoadOrderAsync(id);
        if (order == null) return NotFound(new { message = "Order langganan tidak ditemukan." });
        return Ok(ToDto(order));
    }

    [HttpPut("subscription/orders/{id:int}")]
    public async Task<ActionResult<SubscriptionOrderDto>> UpdateOrder(int id, [FromBody] UpdateSubscriptionOrderRequest req)
    {
        // Tracked entity: the status/notes changes below must be persisted by SaveChangesAsync.
        var order = await _db.SubscriptionOrders
            .Include(o => o.Plan)
            .Include(o => o.ActivatedMosque)
            .FirstOrDefaultAsync(o => o.Id == id);
        if (order == null) return NotFound(new { message = "Order langganan tidak ditemukan." });

        if (req.AdminNotes != null)
        {
            var notes = req.AdminNotes.Trim();
            if (notes.Length > 1000)
                return BadRequest(new { message = "Catatan admin maksimal 1000 karakter." });
            order.AdminNotes = notes.Length == 0 ? null : notes;
        }

        var nextStatus = (req.Status ?? "").Trim().ToLowerInvariant();
        if (nextStatus.Length > 0 && nextStatus != order.Status)
        {
            if (order.Status == OrderStatuses.Activated)
                return Conflict(new { message = "Order yang sudah diaktifkan tidak dapat diubah statusnya." });
            if (!OrderStatuses.Manual.Contains(nextStatus))
                return BadRequest(new { message = "Status order tidak dikenal. Gunakan proses Aktivasi untuk mengaktifkan langganan." });

            order.Status = nextStatus;
            if (nextStatus == OrderStatuses.Paid && order.PaidAt == null) order.PaidAt = DateTime.UtcNow;
        }

        order.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(ToDto(order));
    }

    [HttpPost("subscription/orders/{id:int}/activate")]
    public async Task<ActionResult<ActivateSubscriptionOrderResponse>> ActivateOrder(
        int id, [FromBody] ActivateSubscriptionOrderRequest req)
    {
        await using var trx = await _db.Database.BeginTransactionAsync();

        var order = await _db.SubscriptionOrders
            .Include(o => o.Plan)
            .FirstOrDefaultAsync(o => o.Id == id);
        if (order == null) return NotFound(new { message = "Order langganan tidak ditemukan." });
        if (order.Status == OrderStatuses.Activated)
            return Conflict(new { message = $"Order {order.OrderNumber} sudah diaktifkan sebelumnya." });
        if (order.Status is OrderStatuses.Rejected or OrderStatuses.Cancelled)
            return BadRequest(new { message = "Order yang ditolak atau dibatalkan tidak dapat diaktifkan." });

        var now = DateTime.UtcNow;
        Mosque mosque;

        if (req.CreateMosque == true)
        {
            var sameName = await _db.Mosques.AsNoTracking()
                .Where(m => !m.IsDemo)
                .AnyAsync(m => m.Name.ToLower() == order.MosqueName.ToLower());
            if (sameName)
                return Conflict(new
                {
                    message = $"Masjid bernama \"{order.MosqueName}\" sudah terdaftar. Pilih opsi menggunakan masjid yang sudah ada."
                });

            if (req.OpeningBalance is < 0m)
                return BadRequest(new { message = "Saldo awal tidak boleh negatif." });
            if (req.OpeningBalance is > 999_999_999_999m)
                return BadRequest(new { message = "Saldo awal terlalu besar." });
            var opening = Math.Round(req.OpeningBalance ?? 0m, 0, MidpointRounding.AwayFromZero);

            mosque = await MosqueProvisioning.CreateAsync(
                _db, order.MosqueName, order.Area, order.Address,
                phone: null, email: null, description: null, officeHours: null,
                opening, order.Plan.TrialDays, now);
        }
        else
        {
            if (req.MosqueId == null)
                return BadRequest(new { message = "Pilih masjid yang akan diaktifkan, atau pilih untuk membuat masjid baru dari data order." });
            var mosqueId = req.MosqueId.Value;
            var found = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == mosqueId);
            if (found == null)
                return BadRequest(new { message = "Masjid yang dipilih tidak ditemukan." });
            if (found.IsDemo)
                return BadRequest(new { message = "Masjid demo adalah tenant contoh dan tidak memerlukan langganan." });
            mosque = found;
        }

        Subscriptions.Extend(mosque, order.BillingCycle, now);
        order.Status = OrderStatuses.Activated;
        order.ActivatedAt = now;
        order.ActivatedMosqueId = mosque.Id;
        order.PaidAt ??= now;
        order.UpdatedAt = now;
        await _db.SaveChangesAsync();
        await trx.CommitAsync();

        order.ActivatedMosque = mosque;
        var status = Subscriptions.Evaluate(mosque, _options.GraceDays, now);
        return Ok(new ActivateSubscriptionOrderResponse(
            ToDto(order), mosque.Id, mosque.Slug, mosque.Name, SubscriptionStatusController.ToStatusDto(status)));
    }

    // ---------------------------------------------------------------- manual extend
    [HttpPost("mosques/{id:int}/subscription/extend")]
    public async Task<ActionResult<ExtendSubscriptionResponse>> ExtendMosque(int id, [FromBody] ExtendSubscriptionRequest req)
    {
        var mosque = await _db.Mosques.FirstOrDefaultAsync(m => m.Id == id);
        if (mosque == null) return NotFound(new { message = "Masjid tidak ditemukan." });
        if (mosque.IsDemo)
            return BadRequest(new { message = "Masjid demo adalah tenant contoh dan tidak memerlukan langganan." });

        var cycle = BillingCycles.Normalize(req.BillingCycle);
        if (cycle.Length == 0)
            return BadRequest(new { message = "Pilih siklus perpanjangan bulanan atau tahunan." });

        var now = DateTime.UtcNow;
        Subscriptions.Extend(mosque, cycle, now);
        await _db.SaveChangesAsync();

        var status = Subscriptions.Evaluate(mosque, _options.GraceDays, now);
        return Ok(new ExtendSubscriptionResponse(
            mosque.Id, mosque.Slug, mosque.Name, SubscriptionStatusController.ToStatusDto(status)));
    }

    // ---------------------------------------------------------------- helpers
    private Task<SubscriptionOrder?> LoadOrderAsync(int id) =>
        _db.SubscriptionOrders.AsNoTracking()
            .Include(o => o.Plan)
            .Include(o => o.ActivatedMosque)
            .FirstOrDefaultAsync(o => o.Id == id);

    private static SubscriptionOrderDto ToDto(SubscriptionOrder o) => new(
        o.Id,
        o.OrderNumber,
        o.PlanId,
        o.Plan?.Name ?? "",
        o.MosqueName,
        o.Area,
        o.Address,
        o.ContactName,
        o.ContactEmail,
        o.ContactPhone,
        o.BillingCycle,
        BillingCycles.Label(o.BillingCycle),
        o.Amount,
        o.Notes,
        o.AdminNotes,
        o.Status,
        OrderStatuses.Label(o.Status),
        o.CreatedAt,
        o.UpdatedAt,
        o.PaidAt,
        o.ActivatedAt,
        o.ActivatedMosqueId,
        o.ActivatedMosque?.Slug,
        o.ActivatedMosque?.Name);
}
