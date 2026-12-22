namespace Amanira.Api.Dtos;

public record SubscriptionStatusDto(
    string State,
    bool IsDemo,
    DateTime? TrialEndsAt,
    DateTime? SubscriptionEndsAt,
    DateTime? GraceEndsAt,
    int? DaysRemaining,
    bool IsLocked);

public record SubscriptionPlanDto(
    int Id,
    string Code,
    string Name,
    string Tagline,
    decimal MonthlyPrice,
    decimal YearlyPrice,
    int TrialDays,
    List<string> Features);

public record PaymentInfoDto(
    string BankName,
    string BankAccountNumber,
    string BankAccountHolder,
    string ContactEmail,
    string ContactWhatsApp,
    string ContactWhatsAppUrl,
    int GraceDays);

public record DemoInfoDto(bool Available, string Slug, string? MosqueName);

public record SubscriptionPublicDto(
    List<SubscriptionPlanDto> Plans,
    PaymentInfoDto Payment,
    DemoInfoDto Demo);

public record CreateSubscriptionOrderRequest(
    string MosqueName,
    string Area,
    string Address,
    string ContactName,
    string ContactEmail,
    string ContactPhone,
    string BillingCycle,
    string? Notes,
    string? PlanCode);

public record SubscriptionOrderPublicDto(
    string OrderNumber,
    string PlanName,
    string MosqueName,
    string BillingCycle,
    string BillingCycleLabel,
    decimal Amount,
    string Status,
    DateTime CreatedAt,
    PaymentInfoDto Payment);

public record SubscriptionOrderDto(
    int Id,
    string OrderNumber,
    int PlanId,
    string PlanName,
    string MosqueName,
    string Area,
    string Address,
    string ContactName,
    string ContactEmail,
    string ContactPhone,
    string BillingCycle,
    string BillingCycleLabel,
    decimal Amount,
    string? Notes,
    string? AdminNotes,
    string Status,
    string StatusLabel,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime? PaidAt,
    DateTime? ActivatedAt,
    int? ActivatedMosqueId,
    string? ActivatedMosqueSlug,
    string? ActivatedMosqueName);

public record UpdateSubscriptionOrderRequest(string? Status, string? AdminNotes);

public record ActivateSubscriptionOrderRequest(int? MosqueId, bool? CreateMosque, decimal? OpeningBalance);

public record ActivateSubscriptionOrderResponse(
    SubscriptionOrderDto Order,
    int MosqueId,
    string MosqueSlug,
    string MosqueName,
    SubscriptionStatusDto Subscription);

public record ExtendSubscriptionRequest(string BillingCycle);

public record ExtendSubscriptionResponse(
    int MosqueId,
    string MosqueSlug,
    string MosqueName,
    SubscriptionStatusDto Subscription);

public record MySubscriptionDto(
    int MosqueId,
    string MosqueSlug,
    string MosqueName,
    SubscriptionStatusDto Subscription);

public record DemoLoginRequest(string Role, string? MosqueSlug);
