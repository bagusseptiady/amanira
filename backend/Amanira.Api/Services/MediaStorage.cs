using System.Globalization;
using System.Text.RegularExpressions;

namespace Amanira.Api.Services;

/// <summary>
/// Stores uploaded portal images (banner pengumuman, galeri foto masjid, QRIS) on local disk.
/// Files are served publicly through <see cref="Controllers.MediaController"/> under /api/media,
/// which keeps them same-origin so the production CSP (`img-src 'self'`) stays strict.
/// </summary>
public sealed class MediaStorage
{
    public const long MaxImageBytes = 5 * 1024 * 1024;

    private static readonly Regex SafeFileName = new(@"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,90}$", RegexOptions.Compiled);
    private static readonly Regex SafePrefix = new(@"^[a-z]{2,16}$", RegexOptions.Compiled);

    private readonly string _root;

    public MediaStorage(string contentRootPath, string? configuredRoot)
    {
        var root = string.IsNullOrWhiteSpace(configuredRoot)
            ? Path.Combine(contentRootPath, "App_Data", "media")
            : Path.IsPathRooted(configuredRoot)
                ? configuredRoot
                : Path.Combine(contentRootPath, configuredRoot);
        _root = Path.GetFullPath(root);
        Directory.CreateDirectory(_root);
    }

    public string RootPath => _root;

    /// <summary>
    /// Validates an uploaded image (size + JPEG/PNG/WEBP magic bytes) and saves it under a random
    /// file name scoped to the mosque. Returns the public relative URL.
    /// </summary>
    public async Task<string> SaveImageAsync(IFormFile? file, int mosqueId, string prefix, CancellationToken ct)
    {
        if (file == null || file.Length <= 0)
            throw new MediaException("Pilih gambar terlebih dahulu.");
        if (file.Length > MaxImageBytes)
            throw new MediaException("Ukuran gambar maksimal 5 MB.");
        if (!SafePrefix.IsMatch(prefix))
            throw new ArgumentException("Prefix tidak valid.", nameof(prefix));

        var bytes = new byte[file.Length];
        await using (var stream = file.OpenReadStream())
        {
            await stream.ReadExactlyAsync(bytes, ct);
        }

        var ext = DetectImageExtension(bytes)
            ?? throw new MediaException("Format gambar harus JPG, PNG, atau WEBP.");

        var dir = Path.Combine(_root, mosqueId.ToString(CultureInfo.InvariantCulture));
        Directory.CreateDirectory(dir);
        var name = $"{prefix}-{Guid.NewGuid():N}.{ext}";
        var fullPath = Path.Combine(dir, name);
        await File.WriteAllBytesAsync(fullPath, bytes, ct);
        return $"/api/media/{mosqueId}/{name}";
    }

    /// <summary>Deletes a previously uploaded image. Static bundled assets are never touched.</summary>
    public void DeleteIfOwned(string? url)
    {
        if (string.IsNullOrEmpty(url)) return;
        if (!url.StartsWith("/api/media/", StringComparison.Ordinal)) return;
        var parts = url.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length != 4) return;
        if (!int.TryParse(parts[2], NumberStyles.None, CultureInfo.InvariantCulture, out _)) return;
        if (!SafeFileName.IsMatch(parts[3])) return;

        try
        {
            var full = Path.GetFullPath(Path.Combine(_root, parts[2], parts[3]));
            if (IsInsideRoot(full) && File.Exists(full)) File.Delete(full);
        }
        catch
        {
            // A missing/unremovable file must never break content updates; the DB row is removed.
        }
    }

    /// <summary>Resolves a public /api/media/{mosqueId}/{fileName} request to a safe physical path.</summary>
    public string? ResolveFile(int mosqueId, string fileName)
    {
        if (string.IsNullOrEmpty(fileName) || !SafeFileName.IsMatch(fileName)) return null;
        if (fileName.Contains("..", StringComparison.Ordinal)) return null;
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp")) return null;

        var full = Path.GetFullPath(Path.Combine(_root, mosqueId.ToString(CultureInfo.InvariantCulture), fileName));
        return IsInsideRoot(full) && File.Exists(full) ? full : null;
    }

    public static string? ContentTypeFor(string fileName) => Path.GetExtension(fileName).ToLowerInvariant() switch
    {
        ".jpg" or ".jpeg" => "image/jpeg",
        ".png" => "image/png",
        ".webp" => "image/webp",
        _ => null
    };

    private bool IsInsideRoot(string fullPath)
    {
        var prefix = _root.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                     + Path.DirectorySeparatorChar;
        return fullPath.StartsWith(prefix, StringComparison.OrdinalIgnoreCase);
    }

    private static string? DetectImageExtension(byte[] b)
    {
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "jpg";
        if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
            && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) return "png";
        if (b.Length >= 12 && b[0] == (byte)'R' && b[1] == (byte)'I' && b[2] == (byte)'F' && b[3] == (byte)'F'
            && b[8] == (byte)'W' && b[9] == (byte)'E' && b[10] == (byte)'B' && b[11] == (byte)'P') return "webp";
        return null;
    }
}

public sealed class MediaException : Exception
{
    public MediaException(string message) : base(message) { }
}
