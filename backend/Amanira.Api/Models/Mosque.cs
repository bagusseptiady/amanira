namespace Amanira.Api.Models;

public class Mosque
{
    public int Id { get; set; }
    public string Slug { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Short area label, e.g. "Tebet, Jakarta Selatan".</summary>
    public string Area { get; set; } = "";
    public string Address { get; set; } = "";
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Description { get; set; }
    public string? TransparencyStatement { get; set; }
    public string? PrivacyNote { get; set; }
    public string? OfficeHours { get; set; }
    public string? ReportingCycle { get; set; }
    public string? ArchiveNote { get; set; }
    public string? InstagramLabel { get; set; }
    public string? InstagramUrl { get; set; }
    public string? YoutubeLabel { get; set; }
    public string? YoutubeUrl { get; set; }
    public string? ImageUrl { get; set; }

    /// <summary>Uploaded QRIS image for sedekah/infak donations (public).</summary>
    public string? QrisImageUrl { get; set; }
    /// <summary>Merchant / mosque label shown next to the QRIS image.</summary>
    public string? QrisMerchantName { get; set; }

    /// <summary>Public demo tenant: always readable, never writable, never expires.</summary>
    public bool IsDemo { get; set; }
    /// <summary>End of the free trial. Null for legacy rows without a subscription record.</summary>
    public DateTime? TrialEndsAt { get; set; }
    /// <summary>End of the paid subscription period. Null when never subscribed (legacy rows stay active).</summary>
    public DateTime? SubscriptionEndsAt { get; set; }

    public List<Transaction> Transactions { get; set; } = new();
    public List<ReportPeriod> ReportPeriods { get; set; } = new();
    public List<User> Users { get; set; } = new();
    public List<Announcement> Announcements { get; set; } = new();
    public List<MosquePhoto> Photos { get; set; } = new();
}
