namespace Amanira.Api.Models;

public static class BillingCycles
{
    public const string Monthly = "monthly";
    public const string Yearly = "yearly";

    public static readonly string[] All = { Monthly, Yearly };

    public static string Label(string cycle) => cycle == Yearly ? "Tahunan" : "Bulanan";

    public static string Normalize(string? value)
    {
        var v = (value ?? "").Trim().ToLowerInvariant();
        if (v is "monthly" or "bulanan") return Monthly;
        if (v is "yearly" or "annual" or "tahunan") return Yearly;
        return "";
    }
}

public static class OrderStatuses
{
    public const string Pending = "pending";
    public const string Contacted = "contacted";
    public const string Paid = "paid";
    public const string Activated = "activated";
    public const string Rejected = "rejected";
    public const string Cancelled = "cancelled";

    public static readonly string[] All = { Pending, Contacted, Paid, Activated, Rejected, Cancelled };
    public static readonly string[] Manual = { Pending, Contacted, Paid, Rejected, Cancelled };

    public static string Label(string status) => status switch
    {
        Pending => "Baru",
        Contacted => "Dihubungi",
        Paid => "Sudah Bayar",
        Activated => "Aktif",
        Rejected => "Ditolak",
        Cancelled => "Dibatalkan",
        _ => status
    };
}

/// <summary>Subscription package offered to mosques (price per billing cycle).</summary>
public class SubscriptionPlan
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string Tagline { get; set; } = "";
    public decimal MonthlyPrice { get; set; }
    public decimal YearlyPrice { get; set; }
    public int TrialDays { get; set; } = 14;
    /// <summary>One feature per line.</summary>
    public string Features { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }

    public List<SubscriptionOrder> Orders { get; set; } = new();
}

/// <summary>A subscription request/invoice submitted from the central landing page.</summary>
public class SubscriptionOrder
{
    public int Id { get; set; }
    public string OrderNumber { get; set; } = "";
    public int PlanId { get; set; }
    public SubscriptionPlan Plan { get; set; } = null!;

    public string MosqueName { get; set; } = "";
    public string Area { get; set; } = "";
    public string Address { get; set; } = "";
    public string ContactName { get; set; } = "";
    public string ContactEmail { get; set; } = "";
    public string ContactPhone { get; set; } = "";

    /// <summary>"monthly" or "yearly".</summary>
    public string BillingCycle { get; set; } = BillingCycles.Monthly;
    /// <summary>Price snapshot at order time.</summary>
    public decimal Amount { get; set; }

    public string? Notes { get; set; }
    public string? AdminNotes { get; set; }
    public string Status { get; set; } = OrderStatuses.Pending;

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime? ActivatedAt { get; set; }

    public int? ActivatedMosqueId { get; set; }
    public Mosque? ActivatedMosque { get; set; }
}
