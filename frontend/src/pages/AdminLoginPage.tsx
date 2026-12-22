import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { Icon } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useMosque } from '../context/MosqueContext';

export function AdminLoginPage() {
  const { login, isAuthenticated } = useAuth();
  const { tenantMode, activeMosque, tenantRootDomain } = useMosque();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/pengurus';

  const isCentral = tenantMode === 'central';
  const isMosqueSubdomain = tenantMode === 'mosque';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (isAuthenticated) {
    return <Navigate to="/pengurus" replace />;
  }

  const badgeLabel = isCentral ? 'Portal Admin Sistem' : 'Portal Pengurus';
  const badgeIcon = isCentral ? 'admin_panel_settings' : 'lock';
  const heading = isCentral ? 'Masuk Admin Sistem' : 'Masuk Pengurus';
  const description = isCentral
    ? `Khusus pengelola sistem AMANIRA untuk mengelola direktori masjid dan akun pengurus melalui portal utama ${tenantRootDomain}.`
    : isMosqueSubdomain
      ? `Khusus untuk Bendahara DKM dan Ketua DKM ${activeMosque?.name ?? 'masjid ini'} yang berwenang mencatat dan menyetujui publikasi laporan keuangan.`
      : 'Khusus untuk pengurus DKM yang berwenang mencatat dan menyetujui publikasi laporan keuangan masjid.';
  const emailPlaceholder = isCentral ? 'admin@nama-domain.id' : 'nama@email.id';
  const submitLabel = isCentral ? 'Masuk ke Panel Admin Sistem' : 'Masuk ke Panel Pengurus';
  const forgotInfo = isCentral
    ? 'Untuk mengatur ulang kata sandi Admin Sistem, hubungi pengelola teknis AMANIRA.'
    : 'Untuk mengatur ulang kata sandi, hubungi Ketua DKM atau pengelola AMANIRA melalui sekretariat masjid.';
  const visitorNote = isCentral
    ? 'Anda pengunjung jamaah? Anda tidak perlu masuk untuk membuka direktori portal masjid.'
    : 'Anda pengunjung jamaah? Anda tidak perlu masuk untuk melihat laporan keuangan masjid.';
  const visitorLinkLabel = isCentral ? 'Lihat Direktori Portal Masjid' : 'Lihat Portal Transparansi Publik';
  const backLong = isCentral ? 'Kembali ke Direktori Portal' : 'Kembali ke Beranda Publik';
  const backShort = isCentral ? 'Kembali ke Direktori' : 'Kembali ke Beranda';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl pt-gutter-md lg:pt-gutter-lg flex items-center justify-between gap-3 no-print">
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-[40px] px-2 -ml-2 rounded text-secondary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
        >
          <Icon name="arrow_back" className="text-[18px]" />
          <span className="hidden sm:inline">{backLong}</span>
          <span className="sm:hidden">{backShort}</span>
        </Link>
        <span className="pill bg-tertiary-container text-on-tertiary-container px-2.5 py-1 shrink-0">
          <Icon name={badgeIcon} className="text-[13px]" />
          {badgeLabel}
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-gutter-md py-gutter-lg lg:py-gutter-xl">
        <section
          aria-labelledby="login-heading"
          className="w-full max-w-[440px] bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg shadow-card animate-scale-in"
        >
          <div className="flex flex-col items-center text-center gap-3">
            <LogoMark size="lg" />
            <div>
              <p className="font-label text-label-md tracking-[0.14em] text-secondary font-semibold">AMANIRA</p>
              <h1 id="login-heading" className="font-headline text-headline-md text-on-surface mt-1">
                {heading}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">{description}</p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
            >
              <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div
              role="status"
              className="bg-primary-container text-on-primary-container border border-outline-variant rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
            >
              <Icon name="info" className="text-[18px] text-primary mt-0.5 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
            <div>
              <label htmlFor="admin-email" className="font-label text-label-md text-on-surface block mb-1.5">
                Email {isCentral ? 'Admin Sistem' : 'Pengurus'}
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder={emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[44px] px-3.5 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="admin-password" className="font-label text-label-md text-on-surface">
                  Kata Sandi
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(forgotInfo);
                  }}
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Lupa kata sandi?
                </button>
              </div>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  className="w-full min-h-[44px] pl-3.5 pr-12 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded transition-colors"
                >
                  <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary mt-2 w-full px-5" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-on-primary/40 border-t-on-primary animate-spin" aria-hidden="true" />
                  Memproses…
                </>
              ) : (
                submitLabel
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-outline-variant text-center flex flex-col gap-1.5">
            <p className="font-body text-body-sm text-on-surface-variant">{visitorNote}</p>
            <Link to="/" className="font-label text-label-md text-primary hover:underline w-fit mx-auto">
              {visitorLinkLabel}
            </Link>
          </div>

          {isCentral && (
            <p className="font-body text-body-sm text-on-surface-variant text-center bg-surface-container-low border border-outline-variant rounded p-3">
              Pengurus masjid (Bendahara DKM &amp; Ketua DKM) masuk melalui subdomain masjid masing-masing, bukan melalui
              portal utama.
            </p>
          )}
        </section>
      </main>

      <footer className="w-full max-w-page mx-auto text-center px-gutter-md pb-gutter-lg">
        <p className="font-body text-body-sm text-on-surface-variant">
          AMANIRA — Mengelola Amanah, Menjaga Kepercayaan.
        </p>
      </footer>
    </div>
  );
}
