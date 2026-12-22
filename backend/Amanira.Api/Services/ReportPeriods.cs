using Amanira.Api.Data;
using Amanira.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Services;

/// <summary>
/// Helper untuk memastikan periode laporan bulanan (dan tahunan) tersedia sebelum transaksi
/// disimpan. Saldo awal periode baru dibawa dari saldo akhir periode sebelumnya.
/// </summary>
public static class ReportPeriods
{
    public static async Task EnsureMonthlyAsync(AppDbContext db, int mosqueId, DateOnly date)
    {
        var key = $"{date.Year}-{date.Month:00}";
        var exists = await db.ReportPeriods.AnyAsync(r =>
            r.MosqueId == mosqueId && r.Mode == ReportModes.Monthly && r.PeriodKey == key);
        if (exists) return;

        var previous = await db.ReportPeriods
            .Where(r => r.MosqueId == mosqueId && r.Mode == ReportModes.Monthly && string.Compare(r.PeriodKey, key) < 0)
            .OrderByDescending(r => r.PeriodKey)
            .FirstOrDefaultAsync();

        decimal opening = 0m;
        if (previous != null)
        {
            var (py, pm) = Labels.ParseMonthKey(previous.PeriodKey);
            var prevIncome = await db.Transactions
                .Where(t => t.MosqueId == mosqueId && t.Status == TxStatuses.Published && t.Type == TxTypes.Income
                         && t.TxDate.Year == py && t.TxDate.Month == pm)
                .SumAsync(t => (decimal?)t.Amount) ?? 0m;
            var prevExpense = await db.Transactions
                .Where(t => t.MosqueId == mosqueId && t.Status == TxStatuses.Published && t.Type == TxTypes.Expense
                         && t.TxDate.Year == py && t.TxDate.Month == pm)
                .SumAsync(t => (decimal?)t.Amount) ?? 0m;
            opening = previous.OpeningBalance + prevIncome - prevExpense;
        }

        db.ReportPeriods.Add(new ReportPeriod
        {
            MosqueId = mosqueId,
            Mode = ReportModes.Monthly,
            PeriodKey = key,
            OpeningBalance = opening,
            PublishedAt = DateTime.UtcNow,
            DocumentNumber = $"LAP-{key}-PUB"
        });
        await db.SaveChangesAsync();

        // Make sure an annual report period exists for the year as well. Its opening
        // balance is the opening balance of the earliest monthly period in that year,
        // which equals the closing balance at the end of the previous year.
        var yearKey = date.Year.ToString();
        var annualExists = await db.ReportPeriods.AnyAsync(r =>
            r.MosqueId == mosqueId && r.Mode == ReportModes.Annual && r.PeriodKey == yearKey);
        if (!annualExists)
        {
            var earliestThisYear = await db.ReportPeriods
                .Where(r => r.MosqueId == mosqueId && r.Mode == ReportModes.Monthly && r.PeriodKey.StartsWith(yearKey))
                .OrderBy(r => r.PeriodKey)
                .FirstAsync();

            db.ReportPeriods.Add(new ReportPeriod
            {
                MosqueId = mosqueId,
                Mode = ReportModes.Annual,
                PeriodKey = yearKey,
                OpeningBalance = earliestThisYear.OpeningBalance,
                PublishedAt = DateTime.UtcNow,
                DocumentNumber = $"LAP-{yearKey}-PUB"
            });
            await db.SaveChangesAsync();
        }
    }
}
