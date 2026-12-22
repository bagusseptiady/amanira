using Amanira.Api.Models;

namespace Amanira.Api.Services;

public sealed class SubscriptionOptions
{
    public int GraceDays { get; init; } = 7;
    public string DemoMosqueSlug { get; init; } = "demo";
    public string BankName { get; init; } = "";
    public string BankAccountNumber { get; init; } = "";
    public string BankAccountHolder { get; init; } = "";
    public string ContactEmail { get; init; } = "";
    public string ContactWhatsApp { get; init; } = "";

    public static SubscriptionOptions FromConfiguration(IConfiguration config, bool isProduction)
    {
        var section = config.GetSection("Subscription");
        var demoSlug = Slugs.Slugify(section["DemoMosqueSlug"] ?? "demo");
        if (string.IsNullOrEmpty(demoSlug)) demoSlug = "demo";

        return new SubscriptionOptions
        {
            GraceDays = Math.Clamp(section.GetValue<int?>("GraceDays") ?? 7, 1, 30),
            DemoMosqueSlug = demoSlug,
            BankName = (section["BankName"] ?? "").Trim(),
            BankAccountNumber = (section["BankAccountNumber"] ?? "").Trim(),
            BankAccountHolder = (section["BankAccountHolder"] ?? "").Trim(),
            ContactEmail = (section["ContactEmail"] ?? "").Trim(),
            ContactWhatsApp = NormalizeWhatsApp(section["ContactWhatsApp"] ?? "")
        };
    }

    /// <summary>
    /// Normalizes an Indonesian WhatsApp number to the international digits used by wa.me
    /// (0858... / 858... / +62 858... -> 62858...).
    /// </summary>
    private static string NormalizeWhatsApp(string value)
    {
        var digits = new string(value.Where(char.IsDigit).ToArray());
        if (digits.StartsWith('0')) return "62" + digits[1..];
        if (digits.StartsWith('8')) return "62" + digits;
        return digits;
    }

    public string WhatsAppUrl
    {
        get
        {
            var digits = new string(ContactWhatsApp.Where(char.IsDigit).ToArray());
            return digits.Length == 0 ? "" : $"https://wa.me/{digits}";
        }
    }

    public bool IsPaymentPlaceholder =>
        BankName.Length == 0 ||
        BankAccountNumber.Length == 0 ||
        BankAccountHolder.Length == 0 ||
        BankAccountNumber == "1234567890" ||
        ContactWhatsApp == "6281234567890";
}

public enum SubscriptionState
{
    Demo,
    Trial,
    Active,
    Grace,
    Expired
}

public sealed record SubscriptionStatus(
    SubscriptionState State,
    bool IsDemo,
    DateTime? TrialEndsAt,
    DateTime? SubscriptionEndsAt,
    DateTime? GraceEndsAt,
    int? DaysRemaining)
{
    public bool IsLocked => State == SubscriptionState.Expired;
    public string StateCode => State.ToString().ToLowerInvariant();
}

public static class Subscriptions
{
    public static SubscriptionStatus Evaluate(Mosque mosque, int graceDays, DateTime nowUtc)
    {
        if (mosque.IsDemo)
            return new SubscriptionStatus(SubscriptionState.Demo, true, null, null, null, null);

        if (mosque.SubscriptionEndsAt is DateTime paidEnd)
        {
            if (paidEnd > nowUtc)
            {
                return new SubscriptionStatus(
                    SubscriptionState.Active, false, mosque.TrialEndsAt, paidEnd, null,
                    DaysLeft(paidEnd, nowUtc));
            }

            var graceEnd = paidEnd.AddDays(graceDays);
            if (graceEnd > nowUtc)
            {
                return new SubscriptionStatus(
                    SubscriptionState.Grace, false, mosque.TrialEndsAt, paidEnd, graceEnd,
                    DaysLeft(graceEnd, nowUtc));
            }

            return new SubscriptionStatus(SubscriptionState.Expired, false, mosque.TrialEndsAt, paidEnd, graceEnd, 0);
        }

        if (mosque.TrialEndsAt is DateTime trialEnd)
        {
            if (trialEnd > nowUtc)
            {
                return new SubscriptionStatus(
                    SubscriptionState.Trial, false, trialEnd, null, null, DaysLeft(trialEnd, nowUtc));
            }
            return new SubscriptionStatus(SubscriptionState.Expired, false, trialEnd, null, null, 0);
        }

        // Legacy rows created before subscriptions existed remain active without an end date.
        return new SubscriptionStatus(SubscriptionState.Active, false, null, null, null, null);
    }

    /// <summary>
    /// Extends the paid period from the current paid end when still active, so renewing early
    /// never loses paid time. An expired subscription or an ongoing free trial restarts from
    /// now, so activation immediately turns the masjid into an active paid subscriber.
    /// </summary>
    public static DateTime Extend(Mosque mosque, string cycle, DateTime nowUtc)
    {
        var baseDate = nowUtc;
        if (mosque.SubscriptionEndsAt is DateTime paidEnd && paidEnd > baseDate) baseDate = paidEnd;

        var next = cycle == BillingCycles.Yearly ? baseDate.AddYears(1) : baseDate.AddMonths(1);
        mosque.SubscriptionEndsAt = next;
        // A paid period replaces any free trial still on record.
        mosque.TrialEndsAt = null;
        return next;
    }

    private static int DaysLeft(DateTime end, DateTime nowUtc) =>
        Math.Max(1, (int)Math.Ceiling((end - nowUtc).TotalDays));
}
