using System.Security.Claims;
using Amanira.Api.Data;
using Amanira.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Services;

public sealed class TenantOptions
{
    public string RootDomain { get; init; } = "amanira.id";
    public bool Enforce { get; init; }
}

public enum TenantKind
{
    /// <summary>Tenant isolation is disabled (local development / tests).</summary>
    Inactive,
    /// <summary>Central host (apex / www): directory + Admin Sistem panel only.</summary>
    Central,
    /// <summary>Mosque subdomain host (&lt;slug&gt;.root): that mosque's portal + pengurus panel.</summary>
    Mosque,
    /// <summary>Host not recognised under the configured root domain.</summary>
    Unknown
}

public sealed class TenantInfo
{
    public TenantKind Kind { get; init; } = TenantKind.Inactive;
    public string? Slug { get; init; }
    public string Host { get; init; } = "";
    public string RootDomain { get; init; } = "";

    public bool IsEnforced => Kind is TenantKind.Central or TenantKind.Mosque or TenantKind.Unknown;

    public static TenantInfo Inactive { get; } = new() { Kind = TenantKind.Inactive };
}

/// <summary>
/// Scoped per request: resolved tenant for the current Host header and, when relevant,
/// the matching mosque and the authenticated user loaded from the database.
/// </summary>
public sealed class TenantContext
{
    public TenantInfo Info { get; set; } = TenantInfo.Inactive;
    public int? MosqueId { get; set; }
    public string? MosqueSlug { get; set; }
    public string? MosqueName { get; set; }
    public User? CurrentUser { get; set; }
    /// <summary>True when the resolved mosque is the public read-only demo tenant.</summary>
    public bool IsDemoTenant { get; set; }

    public bool IsEnforced => Info.IsEnforced;
    public bool IsCentral => Info.Kind == TenantKind.Central && Info.IsEnforced;
    public bool IsMosque => Info.Kind == TenantKind.Mosque && MosqueId.HasValue;
}

public static class TenantResolver
{
    public static TenantInfo Resolve(string? hostHeader, string? rootDomain, bool enforce)
    {
        var host = NormalizeHost(hostHeader);
        var root = NormalizeRoot(rootDomain);

        if (!enforce || root.Length == 0)
            return TenantInfo.Inactive;

        if (host == root || host == $"www.{root}")
            return new TenantInfo { Kind = TenantKind.Central, Host = host, RootDomain = root };

        var suffix = $".{root}";
        if (host.EndsWith(suffix, StringComparison.Ordinal))
        {
            var label = host[..^suffix.Length];
            if (IsValidSlugLabel(label))
                return new TenantInfo { Kind = TenantKind.Mosque, Slug = label, Host = host, RootDomain = root };
        }

        return new TenantInfo { Kind = TenantKind.Unknown, Host = host, RootDomain = root };
    }

    private static string NormalizeHost(string? hostHeader)
    {
        var host = (hostHeader ?? "").Trim().ToLowerInvariant();
        if (host.StartsWith('['))
        {
            var end = host.IndexOf(']');
            if (end > 0) host = host[..(end + 1)];
        }
        else
        {
            var colon = host.IndexOf(':');
            if (colon >= 0) host = host[..colon];
        }
        return host.TrimEnd('.');
    }

    private static string NormalizeRoot(string? rootDomain)
    {
        var root = (rootDomain ?? "").Trim().ToLowerInvariant();
        // Tolerate values such as ".amanira.id" or "https://amanira.id".
        if (root.Contains("://", StringComparison.Ordinal))
        {
            var idx = root.IndexOf("://", StringComparison.Ordinal);
            root = root[(idx + 3)..];
        }
        var slash = root.IndexOf('/');
        if (slash >= 0) root = root[..slash];
        var colon = root.IndexOf(':');
        if (colon >= 0) root = root[..colon];
        return root.Trim('.');
    }

    private static bool IsValidSlugLabel(string label)
    {
        if (label.Length == 0 || label.Length > 80) return false;
        if (label[0] == '-' || label[^1] == '-') return false;
        foreach (var ch in label)
        {
            if (ch is (>= 'a' and <= 'z') or (>= '0' and <= '9') or '-') continue;
            return false;
        }
        return true;
    }
}

/// <summary>
/// Resolves the tenant from the request Host and enforces host-level access rules:
/// - unknown hosts / unknown mosque subdomains are rejected with 404;
/// - public mosque endpoints must match the subdomain tenant, and are not served on the central host;
/// - admin API calls on enforced hosts must belong to the current tenant;
/// - authenticated admin requests always refresh role/name claims from the database so role
///   changes and deleted accounts take effect immediately (not only when the JWT expires).
/// </summary>
public sealed class TenantMiddleware
{
    private readonly RequestDelegate _next;
    private readonly TenantOptions _options;
    private readonly SubscriptionOptions _subscriptionOptions;

    public TenantMiddleware(RequestDelegate next, TenantOptions options, SubscriptionOptions subscriptionOptions)
    {
        _next = next;
        _options = options;
        _subscriptionOptions = subscriptionOptions;
    }

    public async Task InvokeAsync(HttpContext context, TenantContext tenant, AppDbContext db)
    {
        var path = context.Request.Path.Value ?? "";

        // Container/orchestrator health probes and Caddy's internal on-demand TLS check may use
        // any internal Host header (e.g. api:8080).
        if (path.Equals("/api/health", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/api/health/", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/internal/tls-ask", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        var info = TenantResolver.Resolve(context.Request.Host.Value, _options.RootDomain, _options.Enforce);
        tenant.Info = info;

        if (info.Kind == TenantKind.Unknown)
        {
            await WriteJsonAsync(context, StatusCodes.Status404NotFound, "Alamat portal tidak dikenal.");
            return;
        }

        if (info.Kind == TenantKind.Mosque)
        {
            var slug = info.Slug!;
            var mosque = await db.Mosques.AsNoTracking()
                .Where(m => m.Slug == slug)
                .Select(m => new { m.Id, m.Slug, m.Name, m.IsDemo })
                .FirstOrDefaultAsync(context.RequestAborted);

            if (mosque == null)
            {
                tenant.Info = new TenantInfo
                {
                    Kind = TenantKind.Unknown,
                    Host = info.Host,
                    RootDomain = info.RootDomain,
                    Slug = slug
                };
                await WriteJsonAsync(context, StatusCodes.Status404NotFound,
                    "Portal masjid tidak ditemukan. Periksa kembali alamat subdomain Anda.");
                return;
            }

            tenant.MosqueId = mosque.Id;
            tenant.MosqueSlug = mosque.Slug;
            tenant.MosqueName = mosque.Name;
            tenant.IsDemoTenant = mosque.IsDemo;
        }

        var isAdminApi = path.StartsWith("/api/admin", StringComparison.OrdinalIgnoreCase);
        var isLogin = path.Equals("/api/admin/login", StringComparison.OrdinalIgnoreCase);
        if (isAdminApi && !isLogin && context.User.Identity?.IsAuthenticated == true)
        {
            var idClaim = context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.User.FindFirstValue("sub");
            var user = int.TryParse(idClaim, out var userId)
                ? await db.Users.AsNoTracking().Include(u => u.Mosque)
                    .FirstOrDefaultAsync(u => u.Id == userId, context.RequestAborted)
                : null;

            if (user == null)
            {
                await WriteJsonAsync(context, StatusCodes.Status401Unauthorized, "Sesi tidak valid. Silakan masuk kembali.");
                return;
            }

            tenant.CurrentUser = user;
            tenant.IsDemoTenant = tenant.IsDemoTenant || user.Mosque.IsDemo;
            context.User = RefreshPrincipal(context.User, user);

            if (info.Kind == TenantKind.Mosque &&
                (user.Role == Roles.AdminSistem || user.MosqueId != tenant.MosqueId))
            {
                await WriteJsonAsync(context, StatusCodes.Status403Forbidden,
                    "Anda tidak memiliki akses ke portal masjid ini.");
                return;
            }

            if (info.Kind == TenantKind.Central && user.Role != Roles.AdminSistem)
            {
                await WriteJsonAsync(context, StatusCodes.Status403Forbidden,
                    "Hanya Admin Sistem yang dapat menggunakan panel di portal utama.");
                return;
            }

            if (user.Role != Roles.AdminSistem)
            {
                // The public demo tenant is view-only for every role.
                if (user.Mosque.IsDemo &&
                    !HttpMethods.IsGet(context.Request.Method) &&
                    !HttpMethods.IsHead(context.Request.Method) &&
                    !HttpMethods.IsOptions(context.Request.Method))
                {
                    await WriteJsonAsync(context, StatusCodes.Status403Forbidden,
                        "Mode demo hanya untuk melihat tampilan. Perubahan data dinonaktifkan.");
                    return;
                }

                // An expired subscription locks the pengurus panel (the public portal stays online).
                // The status endpoint and /me stay reachable so the panel can explain the lock.
                if (!IsSubscriptionStatusPath(path))
                {
                    var status = Subscriptions.Evaluate(user.Mosque, _subscriptionOptions.GraceDays, DateTime.UtcNow);
                    if (status.IsLocked)
                    {
                        await WriteJsonAsync(context, StatusCodes.Status403Forbidden,
                            "Masa aktif langganan masjid ini telah berakhir. Panel pengurus dikunci; " +
                            "hubungi Admin AMANIRA untuk memperpanjang langganan.");
                        return;
                    }
                }
            }
        }

        await _next(context);
    }

    private static bool IsSubscriptionStatusPath(string path) =>
        path.Equals("/api/admin/subscription", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/admin/subscription/", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/admin/me", StringComparison.OrdinalIgnoreCase);

    private static ClaimsPrincipal RefreshPrincipal(ClaimsPrincipal current, User user)
    {
        var claims = current.Claims
            .Where(c => c.Type != ClaimTypes.Role && c.Type != ClaimTypes.Name)
            .Select(c => new Claim(c.Type, c.Value, c.ValueType, c.Issuer, c.OriginalIssuer))
            .ToList();
        claims.Add(new Claim(ClaimTypes.Role, user.Role));
        claims.Add(new Claim(ClaimTypes.Name, user.Name));

        var identity = new ClaimsIdentity(
            claims,
            current.Identity?.AuthenticationType ?? "Bearer",
            ClaimTypes.Name,
            ClaimTypes.Role);
        return new ClaimsPrincipal(identity);
    }

    private static async Task WriteJsonAsync(HttpContext context, int statusCode, string message)
    {
        if (context.Response.HasStarted) return;
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json; charset=utf-8";
        await context.Response.WriteAsJsonAsync(new { message });
    }
}
