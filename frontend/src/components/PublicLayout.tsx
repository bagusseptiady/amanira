import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import type { MosqueProfile } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { shortMosqueName, useMosque } from '../context/MosqueContext';
import { formatDateFromIsoWib } from '../lib/format';
import { dataStatusLabel } from '../lib/tenant';
import { AnnouncementBanner } from './AnnouncementBanner';
import { Icon } from './Icon';
import { Brand, LogoMark } from './Logo';

const NAV_ITEMS = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/transaksi', label: 'Transaksi', end: false },
  { to: '/laporan', label: 'Laporan', end: false },
  { to: '/tentang', label: 'Tentang Masjid', end: false },
];

const BOTTOM_ITEMS = [
  { to: '/', label: 'Beranda', icon: 'home', match: (p: string) => p === '/' },
  { to: '/transaksi', label: 'Transaksi', icon: 'receipt_long', match: (p: string) => p.startsWith('/transaksi') },
  { to: '/laporan', label: 'Laporan', icon: 'summarize', match: (p: string) => p.startsWith('/laporan') },
  { to: '/tentang', label: 'Masjid', icon: 'mosque', match: (p: string) => p.startsWith('/tentang') },
];

function MosqueSelector({ compact = false }: { compact?: boolean }) {
  const { mosques, activeSlug, activeMosque, setActiveSlug } = useMosque();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('touchstart', onDoc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('touchstart', onDoc);
    };
  }, [open]);

  return (
    <div className="relative" ref={wrapRef}>
      {compact ? (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1 h-9 pl-2.5 pr-2 rounded-full bg-surface-container border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-high transition-colors"
        >
          <Icon name="mosque" className="text-[16px] text-secondary" />
          <span className="max-w-[92px] truncate">{activeMosque ? shortMosqueName(activeMosque.name) : '…'}</span>
          <Icon name="expand_more" className={`text-[18px] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 min-h-[40px] pl-3 pr-2.5 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:bg-surface-container transition-colors"
        >
          <Icon name="mosque" className="text-[18px] text-secondary" />
          <span className="max-w-[170px] truncate">{activeMosque?.name ?? 'Memuat…'}</span>
          <Icon name="expand_more" className={`text-[20px] text-on-surface-variant transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Pilih masjid"
          className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-24px)] bg-surface-container-lowest border border-outline-variant rounded-md shadow-lift p-1.5 z-50 animate-scale-in origin-top-right"
        >
          <p className="px-3 pt-2 pb-1.5 font-label text-label-sm text-on-surface-variant">Pilih Masjid</p>
          {mosques.map((m) => {
            const active = m.slug === activeSlug;
            return (
              <button
                key={m.slug}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setActiveSlug(m.slug);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded text-left transition-colors duration-state-change ${
                  active ? 'bg-primary-container text-on-primary-container' : 'hover:bg-surface-container text-on-surface'
                }`}
              >
                <span className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm truncate">{m.name}</span>
                  <span className={`font-body text-body-sm ${active ? 'text-on-primary-container/80' : 'text-on-surface-variant'}`}>
                    {m.area}
                  </span>
                </span>
                {active && <Icon name="check" className="text-[20px] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Header() {
  const { isAuthenticated } = useAuth();
  const { locked } = useMosque();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname, location.search]);

  const adminLink = isAuthenticated
    ? { to: '/pengurus', label: 'Panel Pengurus' }
    : { to: '/pengurus/login', label: 'Masuk Pengurus' };

  return (
    <header className="sticky top-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant no-print">
      <div className="relative max-w-page mx-auto px-gutter-md lg:px-gutter-xl h-[60px] lg:h-[72px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-6 min-w-0">
          <Brand />
          <nav aria-label="Navigasi utama" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {!locked && (
            <>
              <div className="lg:hidden">
                <MosqueSelector compact />
              </div>
              <div className="hidden lg:block">
                <MosqueSelector />
              </div>
            </>
          )}
          <Link to={adminLink.to} className="hidden lg:inline-flex btn-secondary !min-h-[40px] !px-4 !py-1.5">
            {isAuthenticated && <Icon name="dashboard" className="text-[18px]" />}
            {adminLink.label}
          </Link>
          <button
            type="button"
            aria-label={navOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={navOpen}
            onClick={() => setNavOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface hover:bg-surface-container transition-colors"
          >
            <Icon name={navOpen ? 'close' : 'menu'} className="text-[24px]" />
          </button>
        </div>

        {navOpen && (
          <div className="lg:hidden absolute left-0 right-0 top-full bg-surface-container-lowest border-b border-outline-variant shadow-lift px-gutter-md py-gutter-md flex flex-col gap-1 z-40 animate-fade-in">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link w-full !py-3 ${isActive ? 'nav-link-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="border-t border-outline-variant mt-2 pt-3">
              <Link to={adminLink.to} className="btn-secondary w-full">
                {isAuthenticated && <Icon name="dashboard" className="text-[18px]" />}
                {adminLink.label}
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function Footer() {
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const [profile, setProfile] = useState<MosqueProfile | null>(null);

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    api
      .get<MosqueProfile>(`/mosques/${activeSlug}`)
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      .catch(() => {
        // Footer contact is supplementary; failures are ignored silently.
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  const mosqueName = profile?.name ?? activeMosque?.name ?? 'Masjid';
  const address = profile?.address ?? 'Memuat alamat sekretariat…';
  const contact =
    profile && (profile.phone || profile.email)
      ? [profile.phone ? `Telepon: ${profile.phone}` : null, profile.email ? `Email: ${profile.email}` : null]
          .filter(Boolean)
          .join(' · ')
      : null;

  return (
    <>
      {/* Desktop footer */}
      <footer className="hidden lg:block bg-surface-container-lowest border-t border-outline-variant mt-gutter-section no-print">
        <div className="max-w-page mx-auto px-gutter-xl py-gutter-xl grid grid-cols-12 gap-gutter-lg">
          <div className="col-span-5 flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <LogoMark size="sm" />
              <span className="font-headline text-title-md font-bold tracking-[0.06em] text-on-surface">AMANIRA</span>
            </div>
            <p className="font-body text-body-md text-on-surface">Mengelola Amanah, Menjaga Kepercayaan.</p>
            <p className="font-body text-body-sm text-on-surface-variant max-w-prose">
              Keuangan masjid, terbuka untuk semua. Hanya informasi yang telah disetujui pengurus yang ditampilkan di
              portal publik. Data pribadi donatur dan rekening bank dijaga kerahasiaannya.
            </p>
            <p className="font-body text-body-sm text-on-surface-variant/80 pt-2">
              © {new Date().getFullYear()} AMANIRA ·{' '}
              {tenantMode === 'local'
                ? 'Data ilustratif untuk keperluan demonstrasi.'
                : 'Mengelola Amanah, Menjaga Kepercayaan.'}
            </p>
          </div>

          <div className="col-span-3 flex flex-col gap-2.5">
            <h3 className="font-label text-label-md text-on-surface">Halaman Publik</h3>
            <nav aria-label="Tautan footer" className="flex flex-col gap-2">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="font-body text-body-sm text-on-surface-variant hover:text-on-surface transition-colors w-fit"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="col-span-4 flex flex-col gap-2">
            <h3 className="font-label text-label-md text-on-surface">Kontak {mosqueName}</h3>
            <p className="font-body text-body-sm text-on-surface-variant">{address}</p>
            {contact && <p className="font-body text-body-sm text-on-surface-variant">{contact}</p>}
            <p className="font-body text-body-sm text-on-surface-variant">
              Laporan resmi hanya diterbitkan melalui portal AMANIRA oleh pengurus yang berwenang.
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile footer */}
      <footer className="lg:hidden mt-gutter-section mx-gutter-md mb-gutter-md bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-2.5 no-print">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LogoMark size="sm" />
            <span className="font-headline text-title-sm font-bold tracking-[0.06em] text-on-surface">AMANIRA</span>
          </div>
          <span className="pill bg-tertiary-container text-on-tertiary-container">
            {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
          </span>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          Keuangan masjid, terbuka untuk semua. Hanya informasi yang telah disetujui pengurus yang ditampilkan di
          portal publik.
        </p>
        <div className="border-t border-outline-variant pt-2.5">
          <p className="font-label text-label-md text-on-surface">{mosqueName}</p>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{address}</p>
          {contact && <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{contact}</p>}
        </div>
        <p className="font-body text-[11px] text-on-surface-variant/80">
          © {new Date().getFullYear()} AMANIRA · Mengelola Amanah, Menjaga Kepercayaan.
        </p>
      </footer>
    </>
  );
}

function BottomNav() {
  const location = useLocation();
  return (
    <nav
      aria-label="Navigasi bawah"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-t border-outline-variant no-print"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-4 h-16">
        {BOTTOM_ITEMS.map((item) => {
          const active = item.match(location.pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-0.5"
            >
              <span
                className={`inline-flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                  active ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant'
                }`}
              >
                <Icon name={item.icon} className="text-[20px]" filled={active} />
              </span>
              <span
                className={`font-label text-[11px] leading-none ${
                  active ? 'text-on-surface font-semibold' : 'text-on-surface-variant'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function PublicLoading({ message }: { message: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 py-24 px-gutter-md text-center">
      <span className="w-9 h-9 rounded-full border-2 border-outline-variant border-t-secondary animate-spin" aria-hidden="true" />
      <p className="font-body text-body-md text-on-surface-variant">{message}</p>
    </div>
  );
}

export function PublicLayout() {
  const { mosques, loading, error, reload, activeSlug } = useMosque();

  if (loading && mosques.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-surface">
        <Header />
        <PublicLoading message="Memuat data masjid…" />
      </div>
    );
  }

  if (error && mosques.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-surface">
        <Header />
        <div className="flex-1 flex items-center justify-center px-gutter-md py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="cloud_off" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat data masjid</h1>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>
              <Icon name="refresh" className="text-[18px]" />
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-20 lg:pb-0">
      <Header />
      <AnnouncementBanner slug={activeSlug} />
      <div className="flex-1 flex flex-col">
        <Outlet />
      </div>
      <Footer />
      <BottomNav />
    </div>
  );
}

export function PageHeaderBadge({
  updatedAt,
  className = '',
}: {
  updatedAt?: string | null;
  className?: string;
}) {
  const { tenantMode, activeMosque } = useMosque();
  return (
    <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
      <span className="pill bg-tertiary-container text-on-tertiary-container">
        <Icon name="verified" className="text-[13px]" />
        {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
      </span>
      {updatedAt && (
        <span className="font-body text-body-sm text-on-surface-variant">
          Diperbarui {formatDateFromIsoWib(updatedAt)}
        </span>
      )}
    </div>
  );
}
