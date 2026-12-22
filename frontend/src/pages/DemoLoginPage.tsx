import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { Icon } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { detectTenant } from '../lib/tenant';

type DemoRole = 'bendahara' | 'ketua';

const ROLE_LABEL: Record<DemoRole, string> = {
  bendahara: 'Bendahara DKM',
  ketua: 'Ketua DKM',
};

/**
 * Passwordless entry into the read-only demo tenant. Opened from the landing page buttons
 * ("Masuk Demo sebagai Bendahara DKM / Ketua DKM"); signs in through POST /api/demo/login
 * and forwards to the demo pengurus panel.
 */
export function DemoLoginPage() {
  const [params] = useSearchParams();
  const roleParam = (params.get('role') ?? '').toLowerCase();
  const role: DemoRole | null = roleParam === 'bendahara' || roleParam === 'ketua' ? roleParam : null;
  const mosqueSlug = params.get('mosque') ?? undefined;

  const { loginDemo } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const tenant = detectTenant();
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const started = useRef(false);

  const demoPortalHref =
    tenant.mode === 'local' ? `/?mosque=${encodeURIComponent(mosqueSlug ?? 'demo')}` : '/';

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!role) {
      setError('Peran demo tidak dikenali. Pilih Bendahara DKM atau Ketua DKM dari halaman utama.');
      return;
    }

    const timer = window.setTimeout(() => setSlow(true), 2500);
    (async () => {
      try {
        const user = await loginDemo(role, mosqueSlug);
        toast(`Masuk mode demo sebagai ${user.role}. Panel demo hanya dapat dilihat.`, 'info');
        navigate('/pengurus', { replace: true });
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        window.clearTimeout(timer);
        setSlow(false);
      }
    })();
    return () => window.clearTimeout(timer);
  }, [role, mosqueSlug, loginDemo, navigate, toast]);

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl pt-gutter-md lg:pt-gutter-lg flex items-center justify-between gap-3 no-print">
        <Link
          to={demoPortalHref}
          className="inline-flex items-center gap-2 min-h-[40px] px-2 -ml-2 rounded text-secondary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
        >
          <Icon name="arrow_back" className="text-[18px]" />
          Kembali ke Portal Demo
        </Link>
        <span className="pill bg-tertiary-container text-on-tertiary-container px-2.5 py-1 shrink-0">
          <Icon name="visibility" className="text-[13px]" />
          Mode Demo
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-gutter-md py-gutter-lg lg:py-gutter-xl">
        <section
          aria-labelledby="demo-login-title"
          aria-live="polite"
          className="w-full max-w-[440px] bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col items-center text-center gap-gutter-md shadow-card animate-scale-in"
        >
          <LogoMark size="lg" />
          {error ? (
            <>
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
                <Icon name="error" className="text-[26px]" />
              </span>
              <div>
                <p className="font-label text-label-md tracking-[0.14em] text-secondary font-semibold">AMANIRA DEMO</p>
                <h1 id="demo-login-title" className="font-headline text-headline-md text-on-surface mt-1">
                  Gagal membuka demo
                </h1>
                <p role="alert" className="font-body text-body-md text-on-surface-variant mt-1.5">
                  {error}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full">
                {role && (
                  <button
                    type="button"
                    className="btn-primary flex-1"
                    onClick={() => window.location.reload()}
                  >
                    <Icon name="refresh" className="text-[18px]" />
                    Coba Lagi
                  </button>
                )}
                <Link to={demoPortalHref} className="btn-secondary flex-1">
                  <Icon name="public" className="text-[18px]" />
                  Portal Demo
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="font-label text-label-md tracking-[0.14em] text-secondary font-semibold">AMANIRA DEMO</p>
                <h1 id="demo-login-title" className="font-headline text-headline-md text-on-surface mt-1">
                  Menyiapkan panel demo
                </h1>
                <p className="font-body text-body-md text-on-surface-variant mt-1.5">
                  Masuk sebagai <strong>{role ? ROLE_LABEL[role] : 'pengurus'}</strong> pada tenant demo Masjid
                  Al-Amanah. Anda tidak perlu memasukkan email atau kata sandi.
                </p>
              </div>
              <div className="flex items-center gap-2.5 font-body text-body-sm text-on-surface-variant" role="status">
                <span
                  className="inline-block w-4 h-4 rounded-full border-2 border-secondary/30 border-t-secondary animate-spin"
                  aria-hidden="true"
                />
                {slow ? 'Masih menghubungkan ke server…' : 'Menghubungkan ke portal demo…'}
              </div>
              <div className="w-full rounded-md bg-tertiary-container text-on-tertiary-container px-3.5 py-3 font-body text-body-sm flex items-start gap-2 text-left">
                <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
                <span>
                  Mode demo bersifat baca-saja: seluruh data adalah contoh dan tombol untuk mengubah data dinonaktifkan.
                </span>
              </div>
            </>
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
