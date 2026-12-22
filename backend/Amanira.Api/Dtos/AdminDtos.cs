namespace Amanira.Api.Dtos;

public record LoginRequest(string Email, string Password);

public record AdminUserDto(
    int Id,
    string Name,
    string Email,
    string Role,
    string MosqueSlug,
    string MosqueName,
    string MosqueArea);

public record LoginResponse(string Token, DateTime ExpiresAt, AdminUserDto User);

public record AdminCategoryDto(int Id, string Name, string Type);

public record AdminTransactionDto(
    int Id,
    string Reference,
    DateOnly TxDate,
    string Description,
    int CategoryId,
    string Category,
    string Type,
    decimal Amount,
    string? PublicNote,
    string? InternalNote,
    string? DonorName,
    string Status,
    DateTime CreatedAt,
    DateTime? PublishedAt);

public record AdminOverviewDto(
    MosqueSummaryDto Mosque,
    AdminUserDto User,
    int PendingCount,
    int PublishedThisMonthCount,
    decimal ClosingBalance,
    string PeriodKey,
    string PeriodLabel,
    List<AdminTransactionDto> Pending,
    List<AdminTransactionDto> RecentPublished,
    DateTime? LastPublishedAt,
    List<AdminCategoryDto> Categories);

public record CreateTransactionRequest(
    string Description,
    string Type,
    int CategoryId,
    decimal Amount,
    string? PublicNote,
    DateOnly? TxDate);

public record ApproveResponse(
    AdminTransactionDto Transaction,
    int PendingCount,
    int PublishedThisMonthCount,
    decimal ClosingBalance,
    DateTime? LastPublishedAt,
    string PeriodKey,
    string PeriodLabel);

// ---------------------------------------------------------------- system admin (mosques & users)
public record AdminMosqueDto(
    int Id,
    string Slug,
    string Name,
    string Area,
    string Address,
    string? Phone,
    string? Email,
    string? Description,
    string? OfficeHours,
    int UserCount,
    int TransactionCount,
    int PublishedTransactionCount,
    int PendingTransactionCount,
    string? LatestPeriodKey,
    decimal ClosingBalance,
    DateTime? LastPublishedAt,
    SubscriptionStatusDto Subscription);

public record CreateMosqueRequest(
    string Name,
    string Area,
    string Address,
    string? Phone,
    string? Email,
    string? Description,
    string? OfficeHours,
    decimal? OpeningBalance);

public record UpdateMosqueRequest(
    string Name,
    string Area,
    string Address,
    string? Phone,
    string? Email,
    string? Description,
    string? OfficeHours);

public record AdminManagedUserDto(
    int Id,
    string Name,
    string Email,
    string Role,
    int MosqueId,
    string MosqueName,
    string MosqueSlug,
    string MosqueArea,
    DateTime CreatedAt);

public record CreateUserRequest(
    string Name,
    string Email,
    string Password,
    string Role,
    int MosqueId);

public record UpdateUserRequest(
    string Name,
    string Email,
    string? Password,
    string Role,
    int MosqueId);

// ---------------------------------------------------------------- portal content (Ketua DKM & Admin Sistem)
public record AdminAnnouncementDto(
    int Id,
    string Title,
    string? Subtitle,
    string ImageUrl,
    string? LinkUrl,
    bool IsActive,
    int SortOrder,
    DateTime CreatedAt);

public record AdminPhotoDto(
    int Id,
    string ImageUrl,
    string? Caption,
    bool IsCover,
    int SortOrder,
    DateTime CreatedAt);

public record AdminQrisDto(
    string? ImageUrl,
    string? MerchantName);

public record AdminQrisDonationDto(
    int Id,
    string Reference,
    string? DonorName,
    decimal Amount,
    string Purpose,
    string? Note,
    string Status,
    int? TransactionId,
    string? TransactionReference,
    string? TransactionStatus,
    DateTime CreatedAt,
    DateTime? VerifiedAt);

public record AdminPortalContentDto(
    int MosqueId,
    string MosqueSlug,
    string MosqueName,
    bool IsDemo,
    List<AdminAnnouncementDto> Announcements,
    List<AdminPhotoDto> Photos,
    AdminQrisDto Qris,
    List<AdminQrisDonationDto> Donations);

public record UpdatePhotoRequest(
    string? Caption,
    bool IsCover);
