namespace Amanira.Api.Models;

public class Transaction
{
    public int Id { get; set; }
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;

    /// <summary>Public reference number, e.g. PUB-20261212-01.</summary>
    public string Reference { get; set; } = "";
    public DateOnly TxDate { get; set; }
    public string Description { get; set; } = "";
    public int CategoryId { get; set; }
    public Category Category { get; set; } = null!;

    /// <summary>"Pemasukan" or "Pengeluaran".</summary>
    public string Type { get; set; } = "";
    public decimal Amount { get; set; }

    /// <summary>Approved text that may be shown on the public portal.</summary>
    public string? PublicNote { get; set; }

    // ---- Private fields: never returned by public endpoints ----
    public string? InternalNote { get; set; }
    public string? DonorName { get; set; }

    /// <summary>"pending" or "published".</summary>
    public string Status { get; set; } = TxStatuses.Pending;

    public DateTime CreatedAt { get; set; }
    public int? CreatedByUserId { get; set; }
    public DateTime? PublishedAt { get; set; }
    public int? PublishedByUserId { get; set; }
}
