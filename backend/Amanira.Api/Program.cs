using System.Text;
using System.Threading.RateLimiting;
using Amanira.Api.Data;
using Amanira.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders =
        ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
    // The API is only reachable through the Caddy reverse proxy on the private Compose network
    // (no published port), so forwarded headers from that proxy are trusted.
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("Connection string 'Default' is not configured.");
builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

builder.Services.AddSingleton<TokenService>();
// Local-disk storage for uploaded portal media (banners, gallery photos, QRIS image).
builder.Services.AddSingleton(new MediaStorage(builder.Environment.ContentRootPath, builder.Configuration["Media:RootPath"]));

// Host-based multi-tenant routing: central directory/Admin Sistem on the apex domain,
// one mosque portal + pengurus panel per <slug> subdomain. Disabled outside production
// unless Tenant__Enforce=true (local development keeps the multi-mosque switcher).
var tenantOptions = new TenantOptions
{
    RootDomain = builder.Configuration["Tenant:RootDomain"] ?? "amanira.id",
    Enforce = builder.Configuration.GetValue<bool?>("Tenant:Enforce") ?? builder.Environment.IsProduction()
};
builder.Services.AddSingleton(tenantOptions);
builder.Services.AddScoped<TenantContext>();

var subscriptionOptions = SubscriptionOptions.FromConfiguration(builder.Configuration, builder.Environment.IsProduction());
if (builder.Environment.IsProduction() && subscriptionOptions.IsPaymentPlaceholder)
{
    throw new InvalidOperationException(
        "Informasi pembayaran langganan belum dikonfigurasi. Set Subscription__BankName, " +
        "Subscription__BankAccountNumber, Subscription__BankAccountHolder, Subscription__ContactEmail, dan " +
        "Subscription__ContactWhatsApp dengan data resmi sebelum menjalankan Production.");
}
builder.Services.AddSingleton(subscriptionOptions);

var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtKey = jwtSection["Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
    throw new InvalidOperationException("Jwt:Key wajib dikonfigurasi minimal 32 karakter.");

// The key committed in appsettings.json is for local development only. In Production the
// Jwt__Key environment variable must be replaced with a long random secret so tokens cannot
// be forged (for example: `openssl rand -base64 48`).
const string DevJwtKey = "amanira-local-development-signing-key-2026-change-me-in-production-9f4c2b8e";
if (builder.Environment.IsProduction() && string.Equals(jwtKey, DevJwtKey, StringComparison.Ordinal))
{
    throw new InvalidOperationException(
        "Jwt__Key masih memakai kunci pengembangan. Set Jwt__Key produksi dengan rahasia acak minimal 32 karakter.");
}

var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtSection["Issuer"],
            ValidateAudience = true,
            ValidAudience = jwtSection["Audience"],
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });
builder.Services.AddAuthorization();

// Brute-force protection for the login, demo login, and subscription order endpoints.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
    options.AddPolicy("demo", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: "demo:" + (httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"),
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
    options.AddPolicy("order", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: "order:" + (httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"),
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 6,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
    options.AddPolicy("donation", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: "donation:" + (httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"),
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 8,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        var path = context.HttpContext.Request.Path;
        var message = path.StartsWithSegments("/api/admin/login")
            ? "Terlalu banyak percobaan masuk. Silakan coba lagi dalam 1 menit."
            : path.StartsWithSegments("/api/demo/login")
                ? "Terlalu banyak permintaan akses demo. Silakan coba lagi sebentar lagi."
                : path.Value?.Contains("/qris-donations", StringComparison.OrdinalIgnoreCase) == true
                    ? "Terlalu banyak konfirmasi donasi. Silakan coba lagi beberapa menit lagi."
                    : "Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.";
        await context.HttpContext.Response.WriteAsJsonAsync(new { message }, token);
    };
});

var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>()
              ?? new[] { "http://localhost:5173" };
builder.Services.AddCors(options =>
{
    options.AddPolicy("frontend", policy =>
        policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod());
});

var app = builder.Build();

app.UseForwardedHeaders();

using (var scope = app.Services.CreateScope())
{
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await DbSeeder.SeedAsync(db, logger, app.Configuration, app.Environment);
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Gagal menjalankan migrasi/seed database.");
        throw;
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseMiddleware<TenantMiddleware>();
app.UseAuthorization();

app.MapControllers();
app.MapGet("/api/health", () => Results.Ok(new
{
    status = "ok",
    service = "Amanira.Api",
    timeUtc = DateTime.UtcNow
}));

// On-demand TLS authorization for Caddy (deploy/caddy/Caddyfile): certificate is issued only
// for the apex/www host, the demo tenant, or an existing mosque subdomain. Never exposed publicly
// (Caddy blocks /api/internal/* from the internet).
app.MapGet("/api/internal/tls-ask", async (HttpContext context, AppDbContext db) =>
{
    var domain = (context.Request.Query["domain"].ToString() ?? "").Trim().TrimEnd('.').ToLowerInvariant();
    var root = (tenantOptions.RootDomain ?? "").Trim().Trim('.').ToLowerInvariant();
    if (root.Length == 0 || domain.Length == 0) return Results.NotFound();
    if (domain == root || domain == $"www.{root}") return Results.Ok();
    var suffix = $".{root}";
    if (domain.EndsWith(suffix, StringComparison.Ordinal))
    {
        var slug = domain[..^suffix.Length];
        if (slug.Length is > 0 and <= 80 && !slug.Contains('.') &&
            await db.Mosques.AnyAsync(m => m.Slug == slug, context.RequestAborted))
            return Results.Ok();
    }
    return Results.NotFound();
});

app.Run();
