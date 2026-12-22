namespace Amanira.Api.Models;

public class User
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = "Bendahara DKM";
    public int MosqueId { get; set; }
    public Mosque Mosque { get; set; } = null!;
    public DateTime CreatedAt { get; set; }
}
