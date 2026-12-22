namespace Amanira.Api.Models;

public static class TxTypes
{
    public const string Income = "Pemasukan";
    public const string Expense = "Pengeluaran";
}

public static class TxStatuses
{
    public const string Pending = "pending";
    public const string Published = "published";
}

public static class ReportModes
{
    public const string Monthly = "monthly";
    public const string Annual = "annual";
}

public static class QrisDonationStatuses
{
    /// <summary>Waiting for Bendahara DKM verification; no income transaction exists yet.</summary>
    public const string Pending = "pending";
    /// <summary>Verified by Bendahara DKM; the linked income transaction is pending Ketua DKM approval.</summary>
    public const string Verified = "verified";
    /// <summary>Linked income transaction has been approved and published by Ketua DKM.</summary>
    public const string Published = "published";
    /// <summary>Rejected by Bendahara DKM; no income transaction is created.</summary>
    public const string Rejected = "rejected";
}

public static class Roles
{
    public const string Bendahara = "Bendahara DKM";
    public const string Ketua = "Ketua DKM";
    public const string AdminSistem = "Admin Sistem";

    public static readonly string[] All = { Bendahara, Ketua, AdminSistem };
}
