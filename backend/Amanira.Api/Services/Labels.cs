namespace Amanira.Api.Services;

public static class Labels
{
    private static readonly string[] LongMonths =
    {
        "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    };

    private static readonly string[] ShortMonths =
    {
        "", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
    };

    public static readonly TimeZoneInfo Wib =
        TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");

    public static DateTime ToWibLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Wib);

    public static DateOnly TodayWib() => DateOnly.FromDateTime(ToWibLocal(DateTime.UtcNow));

    public static DateTime WibToUtc(int year, int month, int day, int hour, int minute) =>
        new DateTimeOffset(year, month, day, hour, minute, 0, TimeSpan.FromHours(7)).UtcDateTime;

    public static (int Year, int Month) ParseMonthKey(string key)
    {
        var parts = key.Split('-');
        return (int.Parse(parts[0]), int.Parse(parts[1]));
    }

    public static string MonthLong(string periodKey)
    {
        var (y, m) = ParseMonthKey(periodKey);
        return $"{LongMonths[m]} {y}";
    }

    public static string MonthShort(string periodKey)
    {
        var (y, m) = ParseMonthKey(periodKey);
        return $"{ShortMonths[m]} {y}";
    }

    public static string MonthShortOnly(string periodKey)
    {
        var (_, m) = ParseMonthKey(periodKey);
        return ShortMonths[m];
    }

    public static string DateShort(DateOnly d) => $"{d.Day} {ShortMonths[d.Month]} {d.Year}";

    public static string DateLong(DateOnly d) => $"{d.Day} {LongMonths[d.Month]} {d.Year}";

    public static string DateShortFromKey(string periodKey)
    {
        var (y, m) = ParseMonthKey(periodKey);
        return $"{ShortMonths[m]} {y}";
    }

    public static string PeriodRangeLong(string monthKey)
    {
        var (y, m) = ParseMonthKey(monthKey);
        var lastDay = DateTime.DaysInMonth(y, m);
        return $"1 – {lastDay} {LongMonths[m]} {y}";
    }

    public static int Percent(decimal part, decimal total)
    {
        if (total == 0) return 0;
        return (int)Math.Round(part / total * 100m, MidpointRounding.AwayFromZero);
    }
}
