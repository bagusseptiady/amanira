import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import { BENDAHARA_ROLE, KETUA_ROLE, type AdminQrisDonation } from '../api/types';
import { AdminShell } from '../components/AdminShell';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../context/SubscriptionContext';
import { useToast } from '../context/ToastContext';
import { formatDateTimeWib, formatRupiah } from '../lib/format';

type DonationAction = { kind: 'verify' | 'reject'; donation: AdminQrisDonation };

function statusMeta(status: string): { label: string; icon: string; pill: string } {
  switch (status) {
    case 'verified':
      return {
        label: 'Terverifikasi',
        icon: 'fact_check',
        pill: 'bg-primary-container text-on-primary-container',
      };
    case 'published':
      return {
        label: 'Dipublikasikan',
        icon: 'verified',
        pill: 'bg-success-container text-on-success-container',
      };
    case 'rejected':
      return {
        label: 'Ditolak Bendahara',
        icon: 'block',
        pill: 'bg-danger-container text-on-danger-container',
      };
    default:
      return {
        label: 'Menunggu Verifikasi',
        icon: 'hourglass_top',
        pill: 'bg-tertiary-container text-on-tertiary-container',
      };
  }
}

/** Catatan transaksi ringkas untuk kolom tabel. */
function transactionNote(d: AdminQrisDonation): string {
  if (d.transactionReference) {
    return d.transactionStatus === 'published'
      ? 'Sudah dipublikasikan'
      : 'Menunggu persetujuan Ketua DKM';
  }
  if (d.status === 'rejected') return 'Tidak dibuat';
  if (d.status === 'pending') return 'Belum dibuat';
  return '-';
}

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Halaman verifikasi donasi QRIS untuk pengurus masjid.
 * - Bendahara DKM: memverifikasi pembayaran (membuat transaksi pemasukan pending) atau menolak konfirmasi.
 * - Ketua DKM: memantau status; persetujuan & publikasi dilakukan di Antrean Publikasi.
 * Tenant demo bersifat baca-saja.
 */
export function AdminDonationsPage() {
  const { token, user, logout } = useAuth();
  const { status: subscriptionStatus } = useSubscription();
  const navigate = useNavigate();
  const toast = useToast();

  const isDemo = !!subscriptionStatus?.isDemo;
  const isBendahara = user?.role === BENDAHARA_ROLE && !isDemo;
  const isKetua = user?.role === KETUA_ROLE;
  const canVerify = isBendahara;

  const [donations, setDonations] = useState<AdminQrisDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<DonationAction | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUnauthorized = useCallback(() => {
    logout();
    navigate('/pengurus/login', { replace: true });
  }, [logout, navigate]);

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.get<AdminQrisDonation[]>('/admin/donations', token);
        setDonations(res);
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        const message = errorMessage(err);
        if (silent) toast(message, 'error');
        else setError(message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, handleUnauthorized, toast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirm = async () => {
    if (!action || busy || !token) return;
    setBusy(true);
    try {
      const res = await api.post<AdminQrisDonation>(
        `/admin/donations/${action.donation.id}/${action.kind}`,
        undefined,
        token,
      );
      setDonations((prev) => prev.map((d) => (d.id === res.id ? res : d)));
      toast(
        action.kind === 'verify'
          ? `Donasi ${formatRupiah(res.amount)} diverifikasi dan diajukan ke Ketua DKM untuk disetujui.`
          : `Konfirmasi donasi ${res.reference} ditolak.`,
        action.kind === 'verify' ? 'success' : 'info',
      );
      setAction(null);
      void load(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      toast(errorMessage(err), 'error');
      setAction(null);
      void load(true);
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = donations.filter((d) => d.status === 'pending').length;
  const verifiedCount = donations.filter((d) => d.status === 'verified').length;
  const publishedCount = donations.filter((d) => d.status === 'published').length;

  const summaryCards = [
    { label: 'Menunggu Verifikasi', value: pendingCount, icon: 'hourglass_top', tone: 'bg-tertiary-container text-on-tertiary-container' },
    { label: 'Terverifikasi · Menunggu Ketua', value: verifiedCount, icon: 'fact_check', tone: 'bg-primary-container text-on-primary-container' },
    { label: 'Dipublikasikan', value: publishedCount, icon: 'verified', tone: 'bg-success-container text-on-success-container' },
  ];

  return (
    <AdminShell active="donasi" subtitle={user?.mosqueName ?? 'Donasi QRIS'}>
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-lg">
        <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Verifikasi Donasi</p>
            <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface mt-1">Donasi QRIS</h1>
            <p className="font-body text-body-md text-on-surface-variant mt-1 max-w-2xl">
              Konfirmasi pembayaran QRIS dari jamaah masuk ke halaman ini. Bendahara DKM memeriksa mutasi dana lalu
              memverifikasi atau menolak konfirmasi; transaksi pemasukan yang sudah diverifikasi masuk antrean
              persetujuan dan publikasi Ketua DKM.
            </p>
          </div>
          {isKetua && verifiedCount > 0 && (
            <Link to="/pengurus" className="btn-primary w-full sm:w-auto shrink-0">
              <Icon name="fact_check" className="text-[18px]" />
              Buka Antrean Publikasi
            </Link>
          )}
        </header>

        {isDemo && (
          <div className="rounded-md border border-tertiary/40 bg-tertiary-container text-on-tertiary-container px-4 py-3 flex items-start gap-2.5 font-body text-body-sm">
            <Icon name="lock" className="text-[18px] shrink-0 mt-0.5" />
            <p>Portal demo bersifat baca-saja. Verifikasi donasi QRIS tidak tersedia pada tenant demo.</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:gap-gutter-md">
          {summaryCards.map((c) => (
            <div key={c.label} className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex items-center gap-3">
              <span className={`inline-flex items-center justify-center w-11 h-11 rounded-full shrink-0 ${c.tone}`}>
                <Icon name={c.icon} className="text-[22px]" />
              </span>
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">{c.label}</p>
                <p className="font-metric text-headline-md text-on-surface tabular-nums leading-tight">{c.value}</p>
              </div>
            </div>
          ))}
        </div>

        {isBendahara && (
          <div className="rounded-md bg-primary-container/60 border border-secondary/15 p-3.5 font-body text-body-sm text-on-primary-container flex gap-2.5">
            <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
            <p>
              Sebelum menekan <strong>Verifikasi</strong>, pastikan dana dengan nominal dan waktu yang sesuai benar-benar
              masuk ke rekening/QRIS masjid. Verifikasi akan membuat transaksi pemasukan berstatus <strong>pending</strong>{' '}
              yang menunggu persetujuan &amp; publikasi Ketua DKM. Nama dan catatan donatur hanya terlihat oleh pengurus.
            </p>
          </div>
        )}

        {isKetua && (
          <div className="rounded-md bg-primary-container/60 border border-secondary/15 p-3.5 font-body text-body-sm text-on-primary-container flex gap-2.5">
            <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
            <p>
              Bendahara DKM memverifikasi setiap konfirmasi donasi QRIS terlebih dahulu. Donasi berstatus{' '}
              <strong>Menunggu Ketua</strong> sudah masuk antrean publikasi Anda; buka <strong>Persetujuan Publikasi</strong>{' '}
              untuk menyetujui &amp; mempublikasikannya ke laporan publik.
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-md bg-danger-container text-on-danger-container px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-body-sm">
            <span>{error}</span>
            <button type="button" className="btn-secondary !min-h-[36px] !py-1.5" onClick={() => void load()}>
              Coba Lagi
            </button>
          </div>
        )}

        {loading && donations.length === 0 ? (
          <div className="flex flex-col gap-3">
            <div className="h-40 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
            <div className="h-40 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
          </div>
        ) : donations.length === 0 ? (
          <div className="card p-8 flex flex-col items-center gap-2.5 text-center">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
              <Icon name="volunteer_activism" className="text-[26px]" />
            </span>
            <h2 className="font-title text-title-md text-on-surface">Belum ada konfirmasi donasi QRIS</h2>
            <p className="font-body text-body-sm text-on-surface-variant max-w-md">
              Konfirmasi pembayaran dari jamaah melalui bagian QRIS di portal publik akan tampil di sini untuk
              diverifikasi Bendahara DKM.
            </p>
          </div>
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
            {/* Desktop table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Tanggal</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Referensi &amp; Catatan</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Donatur</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Tujuan</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant text-right">Nominal</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Transaksi</th>
                    <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">Status</th>
                    {canVerify && (
                      <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {donations.map((d) => {
                    const meta = statusMeta(d.status);
                    const [datePart, timePart] = formatDateTimeWib(d.createdAt).split(', ');
                    return (
                      <tr key={d.id}>
                        <td className="px-3 py-3.5 align-top font-body text-body-sm text-on-surface-variant whitespace-nowrap">
                          <span className="block">{datePart}</span>
                          <span className="block text-label-sm mt-0.5">{timePart}</span>
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <span className="font-metric text-label-md text-on-surface block whitespace-nowrap">{d.reference}</span>
                          {d.note && (
                            <span className="font-body text-body-sm text-on-surface-variant block mt-1 max-w-[190px] break-words">
                              {d.note}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top font-body text-body-md text-on-surface max-w-[140px] break-words">
                          {d.donorName || <span className="text-on-surface-variant italic">Hamba Allah</span>}
                        </td>
                        <td className="px-3 py-3.5 align-top font-body text-body-md text-on-surface">{d.purpose}</td>
                        <td className="px-3 py-3.5 align-top text-right font-metric text-title-sm text-on-surface tabular-nums whitespace-nowrap">
                          {formatRupiah(d.amount)}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          {d.transactionReference ? (
                            <>
                              <span className="font-metric text-label-md text-on-surface block whitespace-nowrap">
                                {d.transactionReference}
                              </span>
                              <span className="font-body text-body-sm text-on-surface-variant">{transactionNote(d)}</span>
                            </>
                          ) : (
                            <span className="font-body text-body-sm text-on-surface-variant">{transactionNote(d)}</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <span className={`pill ${meta.pill}`}>
                            <Icon name={meta.icon} className="text-[13px]" />
                            {meta.label}
                          </span>
                        </td>
                        {canVerify && (
                          <td className="px-3 py-3.5 align-top">
                            {d.status === 'pending' ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  className="btn-secondary !min-h-[36px] !px-3 !py-1.5 !text-label-md whitespace-nowrap"
                                  onClick={() => setAction({ kind: 'reject', donation: d })}
                                  disabled={busy}
                                >
                                  Tolak
                                </button>
                                <button
                                  type="button"
                                  className="btn-primary !min-h-[36px] !px-3 !py-1.5 !text-label-md whitespace-nowrap"
                                  onClick={() => setAction({ kind: 'verify', donation: d })}
                                  disabled={busy}
                                >
                                  Verifikasi
                                </button>
                              </div>
                            ) : (
                              <span className="block text-right font-body text-body-sm text-on-surface-variant">
                                {d.status === 'verified' ? 'Menunggu Ketua' : '—'}
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="lg:hidden divide-y divide-outline-variant">
              {donations.map((d) => {
                const meta = statusMeta(d.status);
                return (
                  <div key={d.id} className="p-gutter-md flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-title text-title-sm text-on-surface">
                          {d.donorName || 'Hamba Allah'} · {d.purpose}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {formatDateTimeWib(d.createdAt)}
                        </p>
                      </div>
                      <span className="font-metric text-title-md text-on-surface tabular-nums shrink-0">
                        {formatRupiah(d.amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-metric text-label-md text-on-surface-variant break-all">{d.reference}</span>
                      <span className={`pill ${meta.pill}`}>
                        <Icon name={meta.icon} className="text-[13px]" />
                        {meta.label}
                      </span>
                    </div>
                    {d.note && <p className="font-body text-body-sm text-on-surface-variant">Catatan: {d.note}</p>}
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {d.transactionReference
                        ? `Transaksi ${d.transactionReference} · ${
                            d.transactionStatus === 'published'
                              ? 'sudah dipublikasikan'
                              : 'menunggu persetujuan Ketua DKM'
                          }`
                        : d.status === 'rejected'
                          ? 'Tanpa transaksi pemasukan'
                          : 'Transaksi dibuat setelah verifikasi Bendahara DKM'}
                    </p>
                    {canVerify && d.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          className="btn-secondary flex-1 !min-h-[40px]"
                          onClick={() => setAction({ kind: 'reject', donation: d })}
                          disabled={busy}
                        >
                          <Icon name="close" className="text-[18px]" />
                          Tolak
                        </button>
                        <button
                          type="button"
                          className="btn-primary flex-1 !min-h-[40px]"
                          onClick={() => setAction({ kind: 'verify', donation: d })}
                          disabled={busy}
                        >
                          <Icon name="check_circle" className="text-[18px]" />
                          Verifikasi
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <Modal
        open={action != null}
        onClose={() => {
          if (!busy) setAction(null);
        }}
        labelledBy="donation-action-title"
        panelClassName="max-w-md"
      >
        {action && (
          <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span
                className={`inline-flex items-center justify-center w-11 h-11 rounded-full shrink-0 ${
                  action.kind === 'verify'
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-danger-container text-on-danger-container'
                }`}
              >
                <Icon name={action.kind === 'verify' ? 'fact_check' : 'block'} className="text-[22px]" />
              </span>
              <div>
                <h2 id="donation-action-title" className="font-headline text-title-lg text-on-surface">
                  {action.kind === 'verify' ? 'Verifikasi Donasi QRIS?' : 'Tolak Konfirmasi Donasi?'}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  {action.kind === 'verify'
                    ? 'Pastikan dana benar-benar sudah masuk ke rekening/QRIS masjid. Transaksi pemasukan berstatus pending akan dibuat dan masuk antrean persetujuan Ketua DKM.'
                    : 'Konfirmasi ini akan ditandai ditolak dan tidak dibuatkan transaksi pemasukan. Tindakan ini tidak dapat dibatalkan.'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface-container-low border border-outline-variant p-3.5">
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Donatur</dt>
                <dd className="font-title text-title-sm text-on-surface break-words">
                  {action.donation.donorName || 'Hamba Allah'}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Nominal</dt>
                <dd className="font-metric text-title-sm text-on-surface tabular-nums">{formatRupiah(action.donation.amount)}</dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Tujuan</dt>
                <dd className="font-body text-body-md text-on-surface">{action.donation.purpose}</dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Referensi</dt>
                <dd className="font-metric text-label-md text-on-surface break-all">{action.donation.reference}</dd>
              </div>
              {action.donation.note && (
                <div className="col-span-2">
                  <dt className="font-label text-label-sm text-on-surface-variant">Catatan Donatur</dt>
                  <dd className="font-body text-body-sm text-on-surface">{action.donation.note}</dd>
                </div>
              )}
            </dl>

            <div className="flex items-center justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAction(null)} disabled={busy}>
                Batal
              </button>
              <button type="button" className="btn-primary" onClick={() => void handleConfirm()} disabled={busy}>
                {busy ? (
                  <>
                    <Spinner />
                    Memproses…
                  </>
                ) : action.kind === 'verify' ? (
                  <>
                    <Icon name="check_circle" className="text-[18px]" />
                    Ya, Verifikasi
                  </>
                ) : (
                  <>
                    <Icon name="block" className="text-[18px]" />
                    Ya, Tolak
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminShell>
  );
}
