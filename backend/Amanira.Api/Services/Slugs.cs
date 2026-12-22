using System.Text;

namespace Amanira.Api.Services;

public static class Slugs
{
    // Subdomains reserved for infrastructure (central host / future services).
    private static readonly HashSet<string> Reserved = new(StringComparer.OrdinalIgnoreCase)
    {
        "www", "admin", "api", "app", "mail", "demo"
    };

    public static string Slugify(string name)
    {
        var sb = new StringBuilder();
        var lastDash = true;
        foreach (var ch in (name ?? "").Trim().ToLowerInvariant())
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(ch);
                lastDash = false;
            }
            else if (!lastDash)
            {
                sb.Append('-');
                lastDash = true;
            }
        }
        var slug = sb.ToString().Trim('-');
        if (slug.Length == 0) slug = "masjid";
        if (slug.Length > 56) slug = slug[..56].Trim('-');
        return slug;
    }

    public static string GenerateUniqueSlug(string name, IEnumerable<string> existingSlugs)
    {
        var taken = new HashSet<string>(existingSlugs, StringComparer.OrdinalIgnoreCase);
        foreach (var reserved in Reserved) taken.Add(reserved);

        var baseSlug = Slugify(name);
        var candidate = baseSlug;
        var n = 2;
        while (taken.Contains(candidate))
        {
            candidate = $"{baseSlug}-{n}";
            n++;
        }
        return candidate;
    }
}
