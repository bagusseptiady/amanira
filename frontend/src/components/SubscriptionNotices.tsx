import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { SubscriptionStatus } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../context/SubscriptionContext';
import { Icon } from './Icon';

/** Human friendly label for a subscription state (shared by banners and admin tables). */
export function subscriptionStateLabel(status: SubscriptionStatus | null | undefined): string {
  switch (status?.state) {
    case 'demo':
      return 'Mode Demo';
    case 'trial':
      return 'Uji Coba Gratis';
    case 'active':
      return 'Berlangganan Aktif';
    case 'grace':
      return 'Masa Tenggang';
    case 'expired':
      return 'Langganan Berakhir';
    case 'admin':
      return 'Admin Sistem';
    default:
      return 'Langganan';
  }
}

export function subscriptionStatePillClass(state: string | undefined): string {
  switch (state) {
    case 'demo':
      return 'bg-tertiary-container text-on-tertiary-container';
    case 'trial':
      return 'bg-primary-container text-on-primary-container';
    case 'active':
      return 'bg-success-container text-on-success-container';
    case 'grace':
      return 'bg-tertiary-container text-on-tertiary-container';
    case 'expired':
      return 'bg-danger-container text-on-danger-container';
    default:
      return 'bg-surface-container text-on-surface-variant';
  }
}

export function formatSubscriptionDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function subscriptionSummaryText(status: SubscriptionStatus | null | undefined): string {
  if (!status) return '';
  switch (status.state) {
    case 'demo':
      return 'Tenant demo publik — data contoh, hanya bisa dilihat.';
    case 'trial':
      return status.trialEndsAt
        ? `Uji coba gratis berakhir ${formatSubscriptionDate(status.trialEndsAt)}${
            status.daysRemaining != null ? ` (${status.daysRemaining} hari lagi)` : ''
          }.`
        : 'Masa uji coba gratis.';
    case 'active':
      if (!status.subscriptionEndsAt) return 'Langganan aktif.';
      return `Aktif sampai ${formatSubscriptionDate(status.subscriptionEndsAt)}${
        status.daysRemaining != null ? ` (${status.daysRemaining} hari lagi)` : ''
      }.`;
    case 'grace':
      return status.graceEndsAt
        ? `Langganan berakhir ${formatSubscriptionDate(status.subscriptionEndsAt)}. Panel masih terbuka sampai ${formatSubscriptionDate(
            status.graceEndsAt,
          )}${status.daysRemaining != null ? ` (${status.daysRemaining} hari lagi)` : ''}.`
        : 'Masa tenggang perpanjangan.';
    case 'expired':
      return status.subscriptionEndsAt
        ? `Langganan berakhir ${formatSubscriptionDate(status.subscriptionEndsAt)}.`
        : 'Masa aktif langganan telah berakhir.';
    default:
      return '';
  }
}

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-secondary/30 border-t-secondary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

function SubscriptionLockedScreen() {
  return (
    <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg lg:py-gutter-xl flex items-center justify-center">
      <section
        aria-labelledby="subscription-locked-title"
        className="card max-w-lg w-full p-gutter-lg lg:p-gutter-xl flex flex-col items-center text-center gap-4"
      >
        <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-danger-container text-on-danger-container">
          <Icon name="lock_clock" className="text-[32px]" />
        </span>
        <div>
          <p className="font-label text-label-md tracking-[0.14em] text-danger uppercase">Panel Dikunci</p>
          <h1 id="subscription-locked-title" className="font-headline text-headline-md text-on-surface mt-1">
            Masa aktif langganan telah berakhir
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-2">
            Portal publik masjid tetap dapat diakses jamaah, namun panel pengurus untuk mencatat dan mempublikasikan
            transaksi dikunci sampai langganan diperpanjang.
          </p>
        </div>
        <div className="w-full rounded-md bg-surface-container-low border border-outline-variant p-3.5 font-body text-body-sm text-on-surface-variant">
          Hubungi Admin AMANIRA untuk memperpanjang langganan (Rp50.000/bulan atau Rp500.000/tahun). Setelah
          perpanjangan diverifikasi, panel dapat digunakan kembali tanpa perlu keluar.
        </div>
        <Link to="/" className="btn-primary w-full sm:w-auto px-5">
          <Icon name="public" className="text-[18px]" />
          Buka Portal Publik Masjid
        </Link>
      </section>
    </main>
  );
}

interface SubscriptionNoticeProps {
  children: ReactNode;
}

/**
 * Wraps pengurus panel content: shows a notice for trial/grace/demo states and replaces the
 * panel with a locked screen once the subscription (and grace period) has ended.
 * Admin Sistem and the public demo tenant (view-only) are never locked.
 */
export function SubscriptionNotice({ children }: SubscriptionNoticeProps) {
  const { status, loading, error, reload } = useSubscription();
  const { user } = useAuth();

  // Admin Sistem is not tied to a mosque subscription.
  if (user?.role === 'Admin Sistem') return <>{children}</>;

  if (!status) {
    if (loading) {
      return (
        <div className="flex-1 flex items-center justify-center px-gutter-md py-20" role="status" aria-live="polite">
          <div className="flex items-center gap-2.5 font-body text-body-md text-on-surface-variant">
            <Spinner className="w-5 h-5" />
            Memuat status langganan…
          </div>
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex-1 flex items-center justify-center px-gutter-md py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat status langganan</h1>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>
              <Icon name="refresh" className="text-[18px]" />
              Coba Lagi
            </button>
          </div>
        </div>
      );
    }
    // Not authenticated (guarded by RequireAuth); render children as a safe fallback.
    return <>{children}</>;
  }

  if (status.isLocked) {
    return <SubscriptionLockedScreen />;
  }

  const isDemo = status.isDemo;
  const isTrial = status.state === 'trial';
  const isGrace = status.state === 'grace';
  const isExpiringSoon =
    status.state === 'active' && status.daysRemaining != null && status.daysRemaining > 0 && status.daysRemaining <= 7;
  const showBanner = isDemo || isTrial || isGrace || isExpiringSoon;

  if (!showBanner) return <>{children}</>;

  const tone = isDemo || isGrace || isExpiringSoon
    ? 'bg-tertiary-container text-on-tertiary-container border-tertiary/50'
    : 'bg-primary-container text-on-primary-container border-outline-variant';
  const icon = isDemo ? 'visibility' : isGrace ? 'hourglass_bottom' : isTrial ? 'rocket_launch' : 'schedule';
  const title = isDemo ? `Mode Demo — masuk sebagai ${user?.role ?? 'pengurus'}` : subscriptionStateLabel(status);

  return (
    <>
      <div className="w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl pt-gutter-md lg:pt-gutter-lg no-print">
        <div
          role="status"
          className={`rounded-md border px-4 py-3 flex items-start sm:items-center gap-3 ${tone}`}
        >
          <Icon name={icon} className="text-[20px] shrink-0 hidden sm:block" />
          <div className="min-w-0 flex-1">
            <p className="font-label text-label-lg">{title}</p>
            <p className="font-body text-body-sm opacity-90 mt-0.5">
              {isDemo
                ? 'Semua data di panel ini adalah contoh untuk mencoba alur kerja. Perubahan data dinonaktifkan di mode demo.'
                : subscriptionSummaryText(status)}
              {!isDemo && (
                <>
                  {' '}
                  Hubungi Admin AMANIRA untuk memperpanjang langganan.
                </>
              )}
            </p>
          </div>
        </div>
      </div>
      {children}
    </>
  );
}
