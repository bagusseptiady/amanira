import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BENDAHARA_ROLE, KETUA_ROLE, SYSTEM_ADMIN_ROLE } from '../api/types';
import type { AdminSection } from '../lib/adminNav';
import { useAuth } from '../context/AuthContext';
import { shortMosqueName, useMosque } from '../context/MosqueContext';
import { useToast } from '../context/ToastContext';
import { Icon } from './Icon';
import { SubscriptionNotice } from './SubscriptionNotices';

export function AdminMark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center bg-secondary text-on-primary border border-tertiary/30 rounded shrink-0 ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3L19 8.5V20H5V8.5L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path
          d="M9.5 20V14C9.5 12.6193 10.6193 11.5 12 11.5C13.3807 11.5 14.5 12.6193 14.5 14V20"
          stroke="#D5B77A"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

interface AdminShellProps {
  active: AdminSection;
  subtitle: string;
  children: ReactNode;
}

const NAV_ITEMS: { key: AdminSection; to: string; label: string; systemOnly?: boolean; roles?: string[] }[] = [
  { key: 'publikasi', to: '/pengurus', label: 'Antrean Publikasi' },
  { key: 'donasi', to: '/pengurus/donasi', label: 'Donasi QRIS', roles: [BENDAHARA_ROLE, KETUA_ROLE] },
  { key: 'konten', to: '/pengurus/konten', label: 'Konten Portal', roles: [KETUA_ROLE, SYSTEM_ADMIN_ROLE] },
  { key: 'masjid', to: '/pengurus/masjid', label: 'Kelola Masjid', systemOnly: true },
  { key: 'pengguna', to: '/pengurus/pengguna', label: 'Kelola Pengguna', systemOnly: true },
  { key: 'langganan', to: '/pengurus/langganan', label: 'Order Langganan', systemOnly: true },
];

/**
 * Shared chrome for the pengurus area: brand, role-gated navigation, portal link and logout.
 * The "Kelola Masjid" and "Kelola Pengguna" menus are only shown to Admin Sistem accounts.
 */
export function AdminShell({ active, subtitle, children }: AdminShellProps) {
  const { user, logout } = useAuth();
  const { setActiveSlug, tenantMode } = useMosque();
  const navigate = useNavigate();
  const toast = useToast();

  const isCentralPortal = tenantMode === 'central';
  const isSystemAdmin = user?.role === SYSTEM_ADMIN_ROLE;
  const roleLabel = user?.role || 'Pengurus DKM';
  // Role-specific label for the publication dashboard: Bendahara records transactions,
  // Ketua DKM approves & publishes them, Admin Sistem only monitors.
  const publikasiLabel =
    user?.role === BENDAHARA_ROLE
      ? 'Catat Transaksi'
      : user?.role === KETUA_ROLE
        ? 'Persetujuan Publikasi'
        : 'Ringkasan Publikasi';
  const navItems = NAV_ITEMS.filter(
    (item) =>
      (!item.systemOnly || isSystemAdmin) &&
      (!item.roles || (user != null && item.roles.includes(user.role))),
  ).map((item) => (item.key === 'publikasi' ? { ...item, label: publikasiLabel } : item));

  const handleLogout = () => {
    logout();
    toast('Anda telah keluar dari panel pengurus.', 'info');
    navigate('/pengurus/login', { replace: true });
  };

  const goToPublicPortal = () => {
    // Local development keeps the in-app mosque switcher; on tenant hosts "/" is
    // already the right destination (own public portal on a subdomain, directory on the apex).
    if (tenantMode === 'local' && user?.mosqueSlug) setActiveSlug(user.mosqueSlug);
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="sticky top-0 z-30 bg-primary text-on-primary border-b border-secondary no-print">
        {/* Desktop */}
        <div className="hidden lg:flex max-w-page mx-auto px-gutter-xl h-[72px] items-center justify-between gap-gutter-lg">
          <div className="flex items-center gap-gutter-lg min-w-0 flex-1">
            <div className="flex items-center gap-2.5 min-w-0 shrink-0">
              <AdminMark className="w-9 h-9" />
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-title-md text-on-primary tracking-tight leading-none whitespace-nowrap">
                  AMANIRA Pengurus
                </span>
                <span className="font-label text-label-sm text-on-primary/80 mt-0.5 truncate max-w-[240px] hidden 2xl:block">
                  {subtitle}
                </span>
              </div>
            </div>

            <nav
              aria-label="Navigasi pengurus"
              className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar"
            >
              {navItems.map((item) => {
                const isActive = item.key === active;
                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-3.5 py-2 rounded font-label text-label-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-secondary text-on-secondary'
                        : 'text-on-primary/80 hover:text-on-primary hover:bg-secondary/60'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                to="/"
                onClick={goToPublicPortal}
                className="px-3.5 py-2 rounded text-on-primary/80 hover:text-on-primary hover:bg-secondary/60 font-label text-label-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {isCentralPortal ? 'Direktori Portal' : 'Lihat Portal Publik'}
                <Icon name="open_in_new" className="text-[16px]" />
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className="pill bg-tertiary-container text-on-tertiary-container px-3 py-1"
              title={user ? `${user.name} · ${user.email}` : undefined}
            >
              {roleLabel}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded border border-on-primary/25 text-on-primary hover:bg-secondary font-label text-label-md transition-colors"
            >
              <Icon name="logout" className="text-[18px]" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Mobile */}
        <div className="lg:hidden px-gutter-md h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AdminMark className="w-9 h-9" />
            <div className="min-w-0">
              <span className="font-headline text-title-sm text-on-primary block leading-none">AMANIRA Pengurus</span>
              <span className="font-label text-label-sm text-on-primary/80 block truncate mt-0.5">
                {shortMosqueName(subtitle)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/"
              onClick={goToPublicPortal}
              className="min-h-[40px] px-2.5 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm inline-flex items-center gap-1"
            >
              <span>{isCentralPortal ? 'Direktori' : 'Portal Publik'}</span>
              <Icon name="open_in_new" className="text-[14px]" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar"
              className="inline-flex items-center justify-center w-10 h-10 rounded border border-on-primary/25 text-on-primary hover:bg-secondary transition-colors"
            >
              <Icon name="logout" className="text-[18px]" />
            </button>
          </div>
        </div>

        {/* Mobile section tabs (shown when there is more than one menu item) */}
        {navItems.length > 1 && (
          <nav
            aria-label="Menu pengurus"
            className="lg:hidden flex items-center gap-1.5 px-gutter-md pb-2.5 -mt-1 overflow-x-auto no-scrollbar"
          >
            {navItems.map((item) => {
              const isActive = item.key === active;
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-full font-label text-label-md whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-secondary text-on-secondary'
                      : 'text-on-primary/80 bg-on-primary/5 hover:bg-secondary/60 hover:text-on-primary'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {/* Subscription banners (trial/grace/demo) and the locked screen for expired mosques. */}
      <SubscriptionNotice>{children}</SubscriptionNotice>
    </div>
  );
}
