namespace Amanira.Api.Models;

public class Category
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    /// <summary>"Pemasukan" or "Pengeluaran".</summary>
    public string Type { get; set; } = "";
    public int SortOrder { get; set; }

    public List<Transaction> Transactions { get; set; } = new();
}
