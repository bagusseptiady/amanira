namespace Amanira.Api.Dtos;

public record MosqueSummaryDto(string Slug, string Name, string Area, bool IsDemo = false);

public record MosqueProfileDto(
    string Slug,
    string Name,
    string Area,
    string Address,
    string? Phone,
    string? Email,
    string? Description,
    string? TransparencyStatement,
    string? PrivacyNote,
    string? OfficeHours,
    string? ReportingCycle,
    string? ArchiveNote,
    string? InstagramLabel,
    string? InstagramUrl,
    string? YoutubeLabel,
    string? YoutubeUrl,
    string? ImageUrl,
    string? ActivePeriodKey,
    string? ActivePeriodLabel,
    DateTime? LastPublishedAt);

public record PublicTransactionDto(
    string Reference,
    DateOnly TxDate,
    string Description,
    string Category,
    string Type,
    decimal Amount,
    string? PublicNote,
    DateTime? PublishedAt);

public record CategoryAmountDto(string Name, decimal Amount, int Percent);

public record CashflowPointDto(
    string PeriodKey,
    string Label,
    string ShortLabel,
    decimal Income,
    decimal Expense,
    decimal OpeningBalance,
    decimal ClosingBalance);

public record PeriodOptionDto(string PeriodKey, string Label);

public record ReportOptionsDto(
    List<PeriodOptionDto> Monthly,
    List<PeriodOptionDto> Annual,
    string? DefaultPeriodKey);

public record ReportDto(
    string Mode,
    string PeriodKey,
    string Label,
    string SheetTitle,
    string PeriodLine,
    string MosqueName,
    string MosqueArea,
    decimal OpeningBalance,
    decimal TotalIncome,
    decimal TotalExpense,
    decimal ClosingBalance,
    List<CategoryAmountDto> IncomeByCategory,
    List<CategoryAmountDto> ExpenseByCategory,
    List<CashflowPointDto> Cashflow,
    string CashflowTitle,
    DateTime PublishedAt,
    string DocumentNumber,
    string ApprovedByName,
    string ApprovedByRole,
    int TxCount);

public record OverviewDto(
    MosqueSummaryDto Mosque,
    string PeriodKey,
    string PeriodLabel,
    decimal OpeningBalance,
    decimal TotalIncome,
    decimal TotalExpense,
    decimal ClosingBalance,
    int MonthTxCount,
    List<CashflowPointDto> Cashflow,
    List<CategoryAmountDto> IncomeByCategory,
    List<CategoryAmountDto> ExpenseByCategory,
    List<PublicTransactionDto> RecentTransactions,
    DateTime? LastPublishedAt);

public record TransactionDetailDto(
    PublicTransactionDto Transaction,
    string Category,
    string? PublicNote,
    MosqueSummaryDto Mosque,
    DateTime? PublishedAt,
    string? ReportMonthKey,
    string? ReportMonthLabel);

public record TransactionListDto(List<PublicTransactionDto> Items, int TotalPublished);

// ---------------------------------------------------------------- public portal content (banners, gallery, QRIS)
public record PublicAnnouncementDto(
    int Id,
    string Title,
    string? Subtitle,
    string ImageUrl,
    string? LinkUrl);

public record PublicPhotoDto(
    int Id,
    string ImageUrl,
    string? Caption,
    bool IsCover);

public record PublicQrisDto(
    string ImageUrl,
    string MerchantName,
    bool IsDemo);

public record PublicPortalContentDto(
    List<PublicAnnouncementDto> Announcements,
    List<PublicPhotoDto> Photos,
    string? CoverImageUrl,
    PublicQrisDto? Qris);

public record CreateQrisDonationRequest(
    decimal Amount,
    string Purpose,
    string? DonorName,
    string? Note);

public record QrisDonationReceiptDto(
    string Reference,
    string? TransactionReference,
    decimal Amount,
    string Purpose,
    string Status,
    DateTime CreatedAt,
    string Message);
