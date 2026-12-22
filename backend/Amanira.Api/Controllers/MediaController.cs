using Amanira.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace Amanira.Api.Controllers;

/// <summary>
/// Serves uploaded portal media (banner pengumuman, galeri foto, QRIS) from local storage.
/// Same-origin under /api/media so Caddy/Vite reverse proxies work in every environment.
/// </summary>
[ApiController]
[Route("api/media")]
public class MediaController : ControllerBase
{
    private readonly MediaStorage _media;

    public MediaController(MediaStorage media)
    {
        _media = media;
    }

    [HttpGet("{mosqueId:int}/{fileName}")]
    public IActionResult Get(int mosqueId, string fileName)
    {
        var fullPath = _media.ResolveFile(mosqueId, fileName);
        var contentType = MediaStorage.ContentTypeFor(fileName);
        if (fullPath == null || contentType == null) return NotFound();

        Response.Headers["Cache-Control"] = "public, max-age=2592000, immutable";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return PhysicalFile(fullPath, contentType);
    }
}
