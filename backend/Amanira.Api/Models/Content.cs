namespace Amanira.Api.Models;

/// <summary>
/// Banner pengumuman masjid (mis. kegiatan Ramadan atau ucapan Idul Fitri) yang tampil
/// di bagian atas portal publik. Dikelola oleh Ketua DKM atau Admin Sistem.
/// </summary>
public class Announcement
{
    public int Id { get; set; }
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;

    public string Title { get; set; } = "";
    public string? Subtitle { get; set; }
    public string ImageUrl { get; set; } = "";
    public string? LinkUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }

    public DateTime CreatedAt { get; set; }
    public int? CreatedByUserId { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

/// <summary>Foto masjid untuk galeri dan foto sampul (hero) portal publik.</summary>
public class MosquePhoto
{
    public int Id { get; set; }
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;

    public string ImageUrl { get; set; } = "";
    public string? Caption { get; set; }
    public bool IsCover { get; set; }
    public int SortOrder { get; set; }

    public DateTime CreatedAt { get; set; }
    public int? CreatedByUserId { get; set; }
}

/// <summary>
/// Konfirmasi donasi QRIS dari jamaah. Konfirmasi berstatus pending menunggu verifikasi
/// Bendahara DKM; setelah diverifikasi, dibuat transaksi pemasukan pending yang kemudian
/// disetujui &amp; dipublikasikan oleh Ketua DKM.
/// </summary>
public class QrisDonation
{
    public int Id { get; set; }
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;

    public string Reference { get; set; } = "";
    /// <summary>Private: only visible to pengurus, never returned by public endpoints.</summary>
    public string? DonorName { get; set; }
    public decimal Amount { get; set; }
    public string Purpose { get; set; } = "Sedekah";
    /// <summary>Private note from the donor for pengurus verification.</summary>
    public string? Note { get; set; }
    /// <summary>"pending", "verified", "published" or "rejected".</summary>
    public string Status { get; set; } = "pending";

    public int? TransactionId { get; set; }
    public Transaction? Transaction { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public int? VerifiedByUserId { get; set; }
}
