using Amanira.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Amanira.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Mosque> Mosques => Set<Mosque>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<User> Users => Set<User>();
    public DbSet<ReportPeriod> ReportPeriods => Set<ReportPeriod>();
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<SubscriptionOrder> SubscriptionOrders => Set<SubscriptionOrder>();
    public DbSet<Announcement> Announcements => Set<Announcement>();
    public DbSet<MosquePhoto> MosquePhotos => Set<MosquePhoto>();
    public DbSet<QrisDonation> QrisDonations => Set<QrisDonation>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Mosque>(e =>
        {
            e.HasIndex(m => m.Slug).IsUnique();
            e.Property(m => m.Slug).HasMaxLength(80).IsRequired();
            e.Property(m => m.Name).HasMaxLength(160).IsRequired();
            e.Property(m => m.Area).HasMaxLength(160).IsRequired();
            e.Property(m => m.Address).HasMaxLength(300).IsRequired();
            e.Property(m => m.Phone).HasMaxLength(60);
            e.Property(m => m.Email).HasMaxLength(160);
            e.Property(m => m.Description).HasMaxLength(1500);
            e.Property(m => m.TransparencyStatement).HasMaxLength(1500);
            e.Property(m => m.PrivacyNote).HasMaxLength(1000);
            e.Property(m => m.OfficeHours).HasMaxLength(120);
            e.Property(m => m.ReportingCycle).HasMaxLength(80);
            e.Property(m => m.ArchiveNote).HasMaxLength(120);
            e.Property(m => m.InstagramLabel).HasMaxLength(160);
            e.Property(m => m.InstagramUrl).HasMaxLength(300);
            e.Property(m => m.YoutubeLabel).HasMaxLength(160);
            e.Property(m => m.YoutubeUrl).HasMaxLength(300);
            e.Property(m => m.ImageUrl).HasMaxLength(300);
            e.Property(m => m.QrisImageUrl).HasMaxLength(300);
            e.Property(m => m.QrisMerchantName).HasMaxLength(120);
        });

        b.Entity<Category>(e =>
        {
            e.HasIndex(c => c.Name).IsUnique();
            e.Property(c => c.Name).HasMaxLength(80).IsRequired();
            e.Property(c => c.Type).HasMaxLength(20).IsRequired();
        });

        b.Entity<User>(e =>
        {
            e.HasIndex(u => u.Email).IsUnique();
            e.Property(u => u.Name).HasMaxLength(120).IsRequired();
            e.Property(u => u.Email).HasMaxLength(160).IsRequired();
            e.Property(u => u.PasswordHash).HasMaxLength(400).IsRequired();
            e.Property(u => u.Role).HasMaxLength(80).IsRequired();
            e.HasOne(u => u.Mosque)
                .WithMany(m => m.Users)
                .HasForeignKey(u => u.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Transaction>(e =>
        {
            e.HasIndex(t => new { t.MosqueId, t.Reference }).IsUnique();
            e.HasIndex(t => new { t.MosqueId, t.Status, t.TxDate });
            e.Property(t => t.Reference).HasMaxLength(48).IsRequired();
            e.Property(t => t.Description).HasMaxLength(200).IsRequired();
            e.Property(t => t.Type).HasMaxLength(20).IsRequired();
            e.Property(t => t.Status).HasMaxLength(20).IsRequired();
            e.Property(t => t.Amount).HasPrecision(14, 2);
            e.Property(t => t.PublicNote).HasMaxLength(1000);
            e.Property(t => t.InternalNote).HasMaxLength(1000);
            e.Property(t => t.DonorName).HasMaxLength(200);
            e.HasOne(t => t.Mosque)
                .WithMany(m => m.Transactions)
                .HasForeignKey(t => t.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(t => t.Category)
                .WithMany(c => c.Transactions)
                .HasForeignKey(t => t.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<ReportPeriod>(e =>
        {
            e.HasIndex(r => new { r.MosqueId, r.Mode, r.PeriodKey }).IsUnique();
            e.Property(r => r.Mode).HasMaxLength(20).IsRequired();
            e.Property(r => r.PeriodKey).HasMaxLength(10).IsRequired();
            e.Property(r => r.DocumentNumber).HasMaxLength(60).IsRequired();
            e.Property(r => r.OpeningBalance).HasPrecision(14, 2);
            e.HasOne(r => r.Mosque)
                .WithMany(m => m.ReportPeriods)
                .HasForeignKey(r => r.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<SubscriptionPlan>(e =>
        {
            e.HasIndex(p => p.Code).IsUnique();
            e.Property(p => p.Code).HasMaxLength(40).IsRequired();
            e.Property(p => p.Name).HasMaxLength(100).IsRequired();
            e.Property(p => p.Tagline).HasMaxLength(240).IsRequired();
            e.Property(p => p.MonthlyPrice).HasPrecision(12, 2);
            e.Property(p => p.YearlyPrice).HasPrecision(12, 2);
            e.Property(p => p.Features).HasMaxLength(2000).IsRequired();
        });

        b.Entity<SubscriptionOrder>(e =>
        {
            e.HasIndex(o => o.OrderNumber).IsUnique();
            e.HasIndex(o => o.Status);
            e.Property(o => o.OrderNumber).HasMaxLength(40).IsRequired();
            e.Property(o => o.MosqueName).HasMaxLength(160).IsRequired();
            e.Property(o => o.Area).HasMaxLength(160).IsRequired();
            e.Property(o => o.Address).HasMaxLength(300).IsRequired();
            e.Property(o => o.ContactName).HasMaxLength(120).IsRequired();
            e.Property(o => o.ContactEmail).HasMaxLength(160).IsRequired();
            e.Property(o => o.ContactPhone).HasMaxLength(60).IsRequired();
            e.Property(o => o.BillingCycle).HasMaxLength(20).IsRequired();
            e.Property(o => o.Amount).HasPrecision(12, 2);
            e.Property(o => o.Notes).HasMaxLength(1000);
            e.Property(o => o.AdminNotes).HasMaxLength(1000);
            e.Property(o => o.Status).HasMaxLength(20).IsRequired();
            e.HasOne(o => o.Plan)
                .WithMany(p => p.Orders)
                .HasForeignKey(o => o.PlanId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(o => o.ActivatedMosque)
                .WithMany()
                .HasForeignKey(o => o.ActivatedMosqueId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<Announcement>(e =>
        {
            e.HasIndex(a => new { a.MosqueId, a.IsActive, a.SortOrder });
            e.Property(a => a.Title).HasMaxLength(120).IsRequired();
            e.Property(a => a.Subtitle).HasMaxLength(240);
            e.Property(a => a.ImageUrl).HasMaxLength(300).IsRequired();
            e.Property(a => a.LinkUrl).HasMaxLength(300);
            e.HasOne(a => a.Mosque)
                .WithMany(m => m.Announcements)
                .HasForeignKey(a => a.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MosquePhoto>(e =>
        {
            e.HasIndex(p => new { p.MosqueId, p.SortOrder });
            e.Property(p => p.ImageUrl).HasMaxLength(300).IsRequired();
            e.Property(p => p.Caption).HasMaxLength(200);
            e.HasOne(p => p.Mosque)
                .WithMany(m => m.Photos)
                .HasForeignKey(p => p.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<QrisDonation>(e =>
        {
            e.HasIndex(d => new { d.MosqueId, d.Reference }).IsUnique();
            e.HasIndex(d => new { d.MosqueId, d.Status });
            e.Property(d => d.Reference).HasMaxLength(48).IsRequired();
            e.Property(d => d.DonorName).HasMaxLength(120);
            e.Property(d => d.Amount).HasPrecision(14, 2);
            e.Property(d => d.Purpose).HasMaxLength(20).IsRequired();
            e.Property(d => d.Note).HasMaxLength(500);
            e.Property(d => d.Status).HasMaxLength(20).IsRequired();
            e.HasOne(d => d.Mosque)
                .WithMany()
                .HasForeignKey(d => d.MosqueId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(d => d.Transaction)
                .WithMany()
                .HasForeignKey(d => d.TransactionId)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }
}
