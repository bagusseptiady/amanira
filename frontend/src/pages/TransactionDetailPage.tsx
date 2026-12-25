import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import type { TransactionDetail } from '../api/types';
import { Icon } from '../components/Icon';
import { useMosque } from '../context/MosqueContext';
import { formatDateLong, formatDateTimePukulWib, formatSigned } from '../lib/format';
import { dataStatusLabel } from '../lib/tenant';

const PRIVACY_TEXT =
  'Portal publik hanya menampilkan informasi yang disetujui. Data pribadi donatur, nomor rekening bank, catatan internal pengurus, dan bukti transfer tidak pernah dipublikasikan.';

export function TransactionDetailPage() {
  const { reference = '' } = useParams();
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const [detail, setDetail] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await api.get<TransactionDetail>(
        `/mosques/${activeSlug}/transactions/${encodeURIComponent(reference)}`,
      );
      setDetail(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(errorMessage(err));
      }
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [activeSlug, reference]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="h-10 w-56 rounded bg-surface-container-high animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-8 h-96 rounded-lg bg-surface-container-lowest border border-outline-variant animate-pulse" />
          <div className="lg:col-span-4 h-56 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        </div>
      </main>
    );
  }

  if (notFound || error || !detail) {
    return (
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-16 lg:py-24 flex items-center justify-center">
        <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
            <Icon name={notFound ? 'receipt_long' : 'error'} className="text-[26px]" />
          </span>
          <h1 className="font-headline text-headline-sm text-on-surface">
            {notFound ? 'Transaksi tidak ditemukan' : 'Gagal memuat transaksi'}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {notFound
              ? 'Transaksi ini belum dipublikasikan atau tidak tersedia untuk masjid yang dipilih.'
              : error}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!notFound && (
              <button type="button" className="btn-primary" onClick={() => void load()}>
                <Icon name="refresh" className="text-[18px]" />
                Coba Lagi
              </button>
            )}
            <Link to="/transaksi" className="btn-secondary">
              <Icon name="arrow_back" className="text-[18px]" />
              Kembali ke Riwayat Transaksi
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const tx = detail.transaction;
  const isIncome = tx.type === 'Pemasukan';
  const amountColor = isIncome ? 'text-on-success-container' : 'text-on-danger-container';
  const publishedAt = detail.publishedAt ?? tx.publishedAt;
  const note = detail.publicNote ?? tx.publicNote;
  const reportHref = `/laporan?mode=bulanan&period=${detail.reportMonthKey}`;

  return (
    <>
      {/* ---------------- Mobile ---------------- */}
      <main className="lg:hidden flex-1 px-gutter-md py-gutter-md flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/transaksi"
            className="inline-flex items-center gap-1.5 min-h-[40px] -ml-1 px-1 font-label text-label-lg text-on-surface"
          >
            <Icon name="arrow_back" className="text-[20px]" />
            Detail Transaksi
          </Link>
          <span className="pill bg-tertiary-container text-on-tertiary-container">
            <Icon name="verified" className="text-[13px]" />
            {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
          </span>
        </div>

        <section
          aria-labelledby="m-tx-title"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-2 border-b border-outline-variant pb-3">
            <div className="min-w-0">
              <span
                className={`pill mb-2 ${
                  isIncome
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-danger-container text-on-danger-container'
                }`}
              >
                <Icon name={isIncome ? 'arrow_downward' : 'arrow_upward'} className="text-[13px]" />
                {tx.type}
              </span>
              <h1 id="m-tx-title" className="font-headline text-headline-sm text-on-surface">
                {detail.category}
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {detail.mosque.name} · {detail.mosque.area}
              </p>
            </div>
          </div>

          <div>
            <span className="font-label text-label-sm text-on-surface-variant block">Jumlah Terpublikasi</span>
            <p className={`font-metric text-display-lg-mobile tabular-nums mt-0.5 ${amountColor}`}>
              {formatSigned(tx.amount)}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-outline-variant">
            <div className="bg-surface-container-low border border-outline-variant rounded p-3">
              <dt className="font-label text-label-sm text-on-surface-variant">Tanggal</dt>
              <dd className="font-title text-title-sm text-on-surface mt-0.5">{formatDateLong(tx.txDate)}</dd>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded p-3">
              <dt className="font-label text-label-sm text-on-surface-variant">Kategori</dt>
              <dd className="font-title text-title-sm text-on-surface mt-0.5">{detail.category}</dd>
            </div>
            <div className="col-span-2 bg-surface-container-low border border-outline-variant rounded p-3">
              <dt className="font-label text-label-sm text-on-surface-variant">Nomor Referensi Terpublikasi</dt>
              <dd className="font-metric text-title-sm text-on-surface tabular-nums mt-0.5 break-all">{tx.reference}</dd>
            </div>
          </dl>

          <div className="bg-surface-container-low border border-outline-variant rounded p-3.5">
            <h2 className="font-label text-label-md text-on-surface">Catatan Publik</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              {note ?? 'Tidak ada catatan publik tambahan untuk transaksi ini.'}
            </p>
          </div>
        </section>

        {publishedAt && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex items-start gap-2.5">
            <Icon name="check_circle" className="text-[20px] text-success shrink-0" />
            <div>
              <h2 className="font-headline text-title-sm text-on-surface">Status Publikasi</h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Transaksi ini telah diperiksa dan disetujui pengurus {detail.mosque.name} pada{' '}
                {formatDateTimePukulWib(publishedAt)}.
              </p>
              {detail.reportMonthKey && (
                <Link
                  to={reportHref}
                  className="inline-flex items-center gap-1.5 mt-2 font-label text-label-lg text-primary hover:text-secondary"
                >
                  Lihat Laporan {detail.reportMonthLabel}
                  <Icon name="arrow_forward" className="text-[18px]" />
                </Link>
              )}
            </div>
          </section>
        )}

        <section aria-label="Status dan Privasi" className="bg-primary text-on-primary rounded-md p-gutter-md flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Icon name="shield" className="text-[18px] text-tertiary" />
            <h2 className="font-headline text-title-sm text-on-primary">Disetujui &amp; Terlindungi</h2>
          </div>
          <p className="font-body text-body-sm text-on-primary/85">{PRIVACY_TEXT}</p>
        </section>

        <Link to="/transaksi" className="btn-secondary w-full !bg-surface-container-lowest">
          <Icon name="arrow_back" className="text-[18px]" />
          Kembali ke Riwayat Transaksi
        </Link>
      </main>

      {/* ---------------- Desktop ---------------- */}
      <main className="hidden lg:flex flex-1 w-full max-w-page mx-auto px-gutter-xl py-gutter-xl flex-col gap-gutter-lg">
        <div>
          <Link
            to="/transaksi"
            className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 -ml-3 rounded text-secondary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change"
          >
            <Icon name="arrow_back" className="text-[18px]" />
            Kembali ke Riwayat Transaksi
          </Link>
        </div>

        <div className="grid grid-cols-12 gap-gutter-lg items-start">
          <article className="col-span-8 bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="flex items-start justify-between gap-4 border-b border-outline-variant pb-gutter-lg">
              <div className="flex flex-col gap-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`pill px-3 py-1 ${
                      isIncome
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-danger-container text-on-danger-container'
                    }`}
                  >
                    <Icon name={isIncome ? 'arrow_downward' : 'arrow_upward'} className="text-[14px]" />
                    {tx.type}
                  </span>
                  <span className="pill bg-tertiary-container text-on-tertiary-container">
                    <Icon name="verified" className="text-[14px]" />
                    {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
                  </span>
                </div>
                <h1 className="font-headline text-headline-lg text-on-surface">{detail.category}</h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  {detail.mosque.name} · {detail.mosque.area}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="font-label text-label-md text-on-surface-variant block">Jumlah Terpublikasi</span>
                <p className={`font-metric text-display-lg tabular-nums mt-1 ${amountColor}`}>
                  {formatSigned(tx.amount)}
                </p>
              </div>
            </header>

            <dl className="grid grid-cols-2 gap-gutter-lg">
              <div className="bg-surface-container-low border border-outline-variant rounded p-4">
                <dt className="font-label text-label-sm text-on-surface-variant">Tanggal Transaksi</dt>
                <dd className="font-title text-title-md text-on-surface mt-1">{formatDateLong(tx.txDate)}</dd>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded p-4">
                <dt className="font-label text-label-sm text-on-surface-variant">Kategori</dt>
                <dd className="font-title text-title-md text-on-surface mt-1">{detail.category}</dd>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded p-4">
                <dt className="font-label text-label-sm text-on-surface-variant">Jenis Transaksi</dt>
                <dd className="font-title text-title-md text-on-surface mt-1">{tx.type}</dd>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded p-4">
                <dt className="font-label text-label-sm text-on-surface-variant">Nomor Referensi Terpublikasi</dt>
                <dd className="font-metric text-title-md text-on-surface tabular-nums mt-1 break-all">{tx.reference}</dd>
              </div>
            </dl>

            <section aria-label="Catatan Publik" className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
              <h2 className="font-label text-label-lg text-on-surface">Catatan Publik</h2>
              <p className="font-body text-body-md text-on-surface-variant max-w-prose">
                {note ?? 'Tidak ada catatan publik tambahan untuk transaksi ini.'}
              </p>
            </section>
          </article>

          <aside className="col-span-4 flex flex-col gap-gutter-lg">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Icon name="check_circle" className="text-[20px] text-success" />
                <h2 className="font-headline text-title-md text-on-surface">Status Publikasi</h2>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                {publishedAt
                  ? `Transaksi ini telah diperiksa dan disetujui pengurus ${detail.mosque.name} pada ${formatDateTimePukulWib(publishedAt)}.`
                  : `Transaksi ini telah diperiksa dan disetujui pengurus ${detail.mosque.name}.`}
              </p>
              {detail.reportMonthKey && (
                <div className="pt-3 border-t border-outline-variant">
                  <Link
                    to={reportHref}
                    className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary hover:text-secondary transition-colors"
                  >
                    Lihat Laporan {detail.reportMonthLabel}
                    <Icon name="arrow_forward" className="text-[18px]" />
                  </Link>
                </div>
              )}
            </article>

            <article className="bg-primary text-on-primary rounded-md p-gutter-lg flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <Icon name="shield" className="text-[20px] text-tertiary" />
                <h2 className="font-headline text-title-md text-on-primary">Prinsip Privasi</h2>
              </div>
              <p className="font-body text-body-sm text-on-primary/85">{PRIVACY_TEXT}</p>
            </article>
          </aside>
        </div>
      </main>
    </>
  );
}
