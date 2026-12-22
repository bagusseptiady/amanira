namespace Amanira.Api.Models;

/// <summary>
/// An approved reporting period (monthly or annual) with its opening balance.
/// Income, expense and closing balance are derived from published transactions.
/// </summary>
public class ReportPeriod
{
    public int Id { get; set; }
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;

    /// <summary>"monthly" or "annual".</summary>
    public string Mode { get; set; } = ReportModes.Monthly;
    /// <summary>"YYYY-MM" for monthly, "YYYY" for annual.</summary>
    public string PeriodKey { get; set; } = "";
    public decimal OpeningBalance { get; set; }
    public DateTime PublishedAt { get; set; }
    public string DocumentNumber { get; set; } = "";
}
