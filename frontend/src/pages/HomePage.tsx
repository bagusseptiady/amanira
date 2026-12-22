import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { CashflowPoint, CategoryAmount, Overview, PublicPortalContent, PublicTransaction, Report } from '../api/types';
import { Icon } from '../components/Icon';
import { QrisDonationSection } from '../components/QrisDonationSection';
import { TxDetailModal } from '../components/TxDetailModal';
import { useMosque } from '../context/MosqueContext';
import { formatDateLong, formatDateTimeWib, formatRupiah, formatSigned } from '../lib/format';
import { dataStatusLabel } from '../lib/tenant';

function TypeBadge({ type, size = 'md' }: { type: PublicTransaction['type']; size?: 'sm' | 'md' }) {
  const isIncome = type === 'Pemasukan';
  return (
    <span
      className={`pill ${
        size === 'sm' ? 'px-2.5 py-0.5 !text-[11px]' : 'px-3 py-1 !text-label-sm'
      } ${isIncome ? 'bg-success-container text-on-success-container' : 'bg-danger-container text-on-danger-container'}`}
    >
      <Icon name={isIncome ? 'arrow_downward' : 'arrow_upward'} className={size === 'sm' ? 'text-[13px]' : 'text-[14px]'} />
      {type}
    </span>
  );
}

function CategoryBar({ item, tone }: { item: CategoryAmount; tone: 'success' | 'danger' }) {
  return (
    <div>
      <div className="flex justify-between items-baseline gap-3 text-body-sm mb-1">
        <span className="font-body text-body-sm text-on-surface truncate">{item.name}</span>
        <span className="font-metric text-label-md text-on-surface tabular-nums whitespace-nowrap">
          {formatRupiah(item.amount)}
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
        <div
          className={`h-2 rounded-full progress-bar ${tone === 'success' ? 'bg-success' : 'bg-danger'}`}
          style={{ width: `${Math.min(100, Math.max(item.amount > 0 ? 3 : 0, item.percent))}%` }}
        />
      </div>
    </div>
  );
}

function CashflowChart({
  points,
  range,
  year,
  onRangeChange,
}: {
  points: CashflowPoint[];
  range: '6m' | 'year';
  year: string;
  onRangeChange: (value: '6m' | 'year') => void;
}) {
  const max = Math.max(1, ...points.map((p) => Math.max(p.income, p.expense)));
  const narrow = points.length <= 3;

  return (
    <article className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-headline text-title-lg lg:text-headline-sm text-on-surface">Ringkasan Arus Kas</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Perbandingan pemasukan dan pengeluaran bulanan
          </p>
        </div>
        <select
          aria-label="Pilih periode pelaporan"
          value={range}
          onChange={(e) => onRangeChange(e.target.value as '6m' | 'year')}
          className="min-h-[36px] lg:min-h-[40px] pl-3 py-1.5 bg-surface-container-low border border-outline-variant rounded-input font-label text-label-sm lg:text-label-md text-on-surface shrink-0"
        >
          <option value="6m">6 Bulan Terakhir</option>
          <option value="year">Tahun {year}</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-4 lg:gap-6">
        <div className="flex items-center gap-1.5 lg:gap-2">
          <span className="inline-flex items-center justify-center w-4 h-4 lg:w-5 lg:h-5 rounded-sm bg-success text-on-success">
            <Icon name="arrow_downward" className="text-[12px] lg:text-[14px]" />
          </span>
          <span className="font-label text-label-sm lg:text-label-md text-on-surface">Pemasukan</span>
        </div>
        <div className="flex items-center gap-1.5 lg:gap-2">
          <span className="inline-flex items-center justify-center w-4 h-4 lg:w-5 lg:h-5 rounded-sm bg-danger text-on-danger">
            <Icon name="arrow_upward" className="text-[12px] lg:text-[14px]" />
          </span>
          <span className="font-label text-label-sm lg:text-label-md text-on-surface">Pengeluaran</span>
        </div>
      </div>

      <div className={`w-full pt-1 ${narrow ? 'max-w-xs mx-auto' : ''}`}>
        <div
          className="grid gap-2 lg:gap-4 items-end h-[150px] lg:h-[210px] border-b border-outline-variant pb-2 lg:pb-3 px-1 lg:px-2"
          style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
          role="img"
          aria-label={`Grafik batang arus kas ${points[0]?.label ?? ''} hingga ${points[points.length - 1]?.label ?? ''}`}
        >
          {points.map((p) => {
            const incH = Math.max(3, Math.round((p.income / max) * 100));
            const expH = Math.max(3, Math.round((p.expense / max) * 100));
            return (
              <div key={p.periodKey} className="flex flex-col items-center justify-end h-full">
                <div className="flex items-end gap-1 lg:gap-1.5 h-full w-full justify-center">
                  <div
                    className="w-2.5 lg:w-5 bg-success rounded-t-sm transition-all duration-500"
                    style={{ height: `${incH}%` }}
                    title={`${p.label} Pemasukan: ${formatRupiah(p.income)}`}
                  />
                  <div
                    className="w-2.5 lg:w-5 bg-danger rounded-t-sm border-t-2 border-on-danger/40 transition-all duration-500"
                    style={{ height: `${expH}%` }}
                    title={`${p.label} Pengeluaran: ${formatRupiah(p.expense)}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div
          className="grid gap-2 lg:gap-4 pt-2 px-1 lg:px-2"
          style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
        >
          {points.map((p) => (
            <span key={p.periodKey} className="text-center font-label text-label-sm text-on-surface-variant">
              {p.shortLabel}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

function HomeSkeleton() {
  return (
    <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg lg:gap-gutter-xl">
      <div className="h-56 lg:h-64 rounded-lg bg-surface-container-high animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-gutter-lg">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 lg:h-32 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7 h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        <div className="lg:col-span-5 h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
      </div>
    </main>
  );
}

export function HomePage() {
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const [data, setData] = useState<Overview | null>(null);
  const [content, setContent] = useState<PublicPortalContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<PublicTransaction | null>(null);
  const [range, setRange] = useState<'6m' | 'year'>('6m');
  const [yearCashflow, setYearCashflow] = useState<CashflowPoint[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, portal] = await Promise.all([
        api.get<Overview>(`/mosques/${activeSlug}/overview`),
        api.get<PublicPortalContent>(`/mosques/${activeSlug}/content`).catch(() => null),
      ]);
      setData(res);
      setContent(portal);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeSlug]);

  useEffect(() => {
    setRange('6m');
    setYearCashflow(null);
    setSelectedTx(null);
    void load();
  }, [load]);

  const year = data?.periodKey.slice(0, 4) ?? '2026';

  useEffect(() => {
    if (range !== 'year' || !data) return;
    if (yearCashflow) return;
    let cancelled = false;
    api
      .get<Report>(`/mosques/${activeSlug}/reports/annual/${year}`)
      .then((rep) => {
        if (!cancelled) setYearCashflow(rep.cashflow);
      })
      .catch(() => {
        if (!cancelled) setRange('6m');
      });
    return () => {
      cancelled = true;
    };
  }, [range, data, activeSlug, year, yearCashflow]);

  const chartPoints = useMemo(() => {
    if (!data) return [];
    if (range === 'year' && yearCashflow) return [...yearCashflow].reverse();
    return data.cashflow;
  }, [data, range, yearCashflow]);

  if (loading && !data) return <HomeSkeleton />;

  if (error && !data) {
    return (
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-20 flex items-center justify-center">
        <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
            <Icon name="error" className="text-[26px]" />
          </span>
          <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat ringkasan</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error}</p>
          <button type="button" className="btn-primary" onClick={() => void load()}>
            <Icon name="refresh" className="text-[18px]" />
            Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  if (!data) return null;

  const mosqueName = data.mosque.name;
  const area = data.mosque.area;
  const updatedText = data.lastPublishedAt ? formatDateTimeWib(data.lastPublishedAt) : null;
  const mobileRecent = data.recentTransactions.slice(0, 3);
  const mobileIncome = data.incomeByCategory.slice(0, 2);
  const mobileExpense = data.expenseByCategory.slice(0, 2);
  const heroImage = content?.coverImageUrl || '/images/hero-mosque.jpg';

  return (
    <>
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg lg:gap-gutter-xl">
        {/* ---------------- Mobile hero ---------------- */}
        <section aria-labelledby="mobile-hero-title" className="lg:hidden bg-primary text-on-primary rounded-lg p-gutter-md flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="pill bg-secondary text-on-secondary">
              <span className="w-2 h-2 rounded-full bg-tertiary" aria-hidden="true" />
              Laporan Terpublikasi
            </span>
            <span className="pill bg-tertiary-container text-on-tertiary-container">
              <Icon name="verified" className="text-[14px]" />
              {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <img
              src={heroImage}
              alt={`${mosqueName} ${area}`}
              className="w-16 h-16 rounded object-cover border border-on-primary/20 shrink-0"
            />
            <div className="min-w-0">
              <h1 id="mobile-hero-title" className="font-display text-display-lg-mobile text-on-primary">
                {mosqueName}
              </h1>
              <div className="flex items-center gap-1 text-on-primary/90 mt-0.5">
                <Icon name="location_on" className="text-[16px] text-tertiary" />
                <span className="font-body text-body-sm">{area}</span>
              </div>
            </div>
          </div>
          <p className="font-body text-body-md text-on-primary/85">
            Lihat ringkasan pengelolaan dana dan laporan keuangan masjid.
          </p>
          {updatedText && (
            <p className="font-body text-body-sm text-on-primary/75 border-t border-on-primary/15 pt-2">
              Diperbarui {updatedText}
            </p>
          )}
        </section>

        {/* ---------------- Desktop hero ---------------- */}
        <section
          aria-labelledby="mosque-hero-title"
          className="hidden lg:block bg-primary text-on-primary rounded-lg p-gutter-lg border border-primary"
        >
          <div className="grid grid-cols-12 gap-gutter-lg items-center">
            <div className="col-span-8 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-on-secondary border border-tertiary/30">
                  <span className="w-2 h-2 rounded-full bg-tertiary" aria-hidden="true" />
                  <span className="font-label text-label-sm">Laporan Terpublikasi</span>
                </span>
                {updatedText && (
                  <span className="font-body text-body-sm text-on-primary/80">Diperbarui {updatedText}</span>
                )}
                <span className="pill bg-tertiary-container text-on-tertiary-container">
                  <Icon name="verified" className="text-[14px]" />
                  {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
                </span>
              </div>
              <div>
                <h1 id="mosque-hero-title" className="font-display text-display-lg text-on-primary">
                  {mosqueName}
                </h1>
                <div className="flex items-center gap-1.5 mt-1 text-on-primary/90">
                  <Icon name="location_on" className="text-[18px] text-tertiary" />
                  <span className="font-title text-title-md">{area}</span>
                </div>
              </div>
              <p className="font-body text-body-lg text-on-primary/85 max-w-prose">
                Lihat ringkasan pengelolaan dana dan laporan keuangan masjid yang telah disetujui pengurus untuk
                publik.
              </p>
            </div>
            <div className="col-span-4">
              <div className="rounded-md overflow-hidden border border-on-primary/15 aspect-[4/3] bg-secondary">
                <img src={heroImage} alt={`${mosqueName} ${area}`} className="w-full h-full object-cover" />
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- Mobile summary cards ---------------- */}
        <section aria-label="Ringkasan Keuangan" className="lg:hidden flex flex-col gap-3">
          <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <h2 className="font-label text-label-lg text-on-surface-variant">Total Saldo Terpublikasi</h2>
              <Icon name="account_balance_wallet" className="text-[20px] text-secondary" />
            </div>
            <p className="font-metric text-metric-lg text-on-surface tabular-nums">
              {formatRupiah(data.closingBalance)}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Saldo kas &amp; program aktif</p>
          </article>
          <div className="grid grid-cols-2 gap-3 items-stretch">
            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-3 flex flex-col justify-between gap-2">
              <div>
                <span className="pill bg-success-container text-on-success-container">
                  <Icon name="arrow_downward" className="text-[13px]" />
                  Pemasukan
                </span>
              </div>
              <div>
                <p className="font-metric text-title-lg text-on-surface tabular-nums">
                  {formatRupiah(data.totalIncome)}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">Bulan ini</p>
              </div>
            </article>
            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-3 flex flex-col justify-between gap-2">
              <div>
                <span className="pill bg-danger-container text-on-danger-container">
                  <Icon name="arrow_upward" className="text-[13px]" />
                  Pengeluaran
                </span>
              </div>
              <div>
                <p className="font-metric text-title-lg text-on-surface tabular-nums">
                  {formatRupiah(data.totalExpense)}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">Bulan ini</p>
              </div>
            </article>
          </div>
          <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Icon name="receipt_long" className="text-[20px] text-secondary" />
              <div>
                <h2 className="font-label text-label-lg text-on-surface">Transaksi Bulan Ini</h2>
                <p className="font-body text-body-sm text-on-surface-variant">{data.periodLabel}</p>
              </div>
            </div>
            <p className="font-metric text-metric-md text-on-surface tabular-nums">{data.monthTxCount}</p>
          </article>
        </section>

        {/* ---------------- Desktop summary cards ---------------- */}
        <section aria-label="Ringkasan Keuangan" className="hidden lg:block">
          <div className="grid grid-cols-4 gap-gutter-lg items-stretch">
            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3 shadow-card">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-label text-label-lg text-on-surface-variant">Total Saldo Terpublikasi</h2>
                <Icon name="account_balance_wallet" className="text-[20px] text-secondary" />
              </header>
              <div>
                <p className="font-metric text-metric-lg text-on-surface tabular-nums">
                  {formatRupiah(data.closingBalance)}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">Saldo kas &amp; program aktif</p>
              </div>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-label text-label-lg text-on-surface-variant">Pemasukan Bulan Ini</h2>
                <span className="pill bg-success-container text-on-success-container shrink-0">
                  <Icon name="arrow_downward" className="text-[14px]" />
                  Masuk
                </span>
              </header>
              <div>
                <p className="font-metric text-metric-lg text-on-surface tabular-nums">
                  {formatRupiah(data.totalIncome)}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">Periode {data.periodLabel}</p>
              </div>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-label text-label-lg text-on-surface-variant">Pengeluaran Bulan Ini</h2>
                <span className="pill bg-danger-container text-on-danger-container shrink-0">
                  <Icon name="arrow_upward" className="text-[14px]" />
                  Keluar
                </span>
              </header>
              <div>
                <p className="font-metric text-metric-lg text-on-surface tabular-nums">
                  {formatRupiah(data.totalExpense)}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">Periode {data.periodLabel}</p>
              </div>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3 shadow-card">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-label text-label-lg text-on-surface-variant">Transaksi Bulan Ini</h2>
                <Icon name="receipt_long" className="text-[20px] text-secondary" />
              </header>
              <div>
                <p className="font-metric text-metric-lg text-on-surface tabular-nums">{data.monthTxCount}</p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">Catatan terpublikasi</p>
              </div>
            </article>
          </div>
        </section>

        {/* ---------------- QRIS sedekah / infak ---------------- */}
        {content?.qris && (
          <QrisDonationSection slug={activeSlug} mosqueName={mosqueName} qris={content.qris} />
        )}

        {/* ---------------- Chart + Category breakdown ---------------- */}
        <section aria-label="Arus Kas dan Rincian Kategori" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          {chartPoints.length > 0 ? (
            <CashflowChart
              points={chartPoints}
              range={range}
              year={year}
              onRangeChange={(v) => {
                setYearCashflow(null);
                setRange(v);
              }}
            />
          ) : (
            <article className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex items-center justify-center text-on-surface-variant font-body text-body-md">
              Belum ada data arus kas.
            </article>
          )}

          {/* Desktop breakdown */}
          <article className="hidden lg:flex lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex-col gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Rincian Kategori</h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Pemasukan dan pengeluaran {data.periodLabel}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1.5">
                <Icon name="arrow_downward" className="text-[16px] text-success" />
                <h3 className="font-title text-title-sm text-on-surface">Pemasukan</h3>
                <span className="ml-auto font-metric text-label-md text-on-surface-variant tabular-nums">
                  {formatRupiah(data.totalIncome)}
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                {data.incomeByCategory.map((c) => (
                  <CategoryBar key={c.name} item={c} tone="success" />
                ))}
              </div>
            </div>

            <hr className="border-outline-variant" />

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1.5">
                <Icon name="arrow_upward" className="text-[16px] text-danger" />
                <h3 className="font-title text-title-sm text-on-surface">Pengeluaran</h3>
                <span className="ml-auto font-metric text-label-md text-on-surface-variant tabular-nums">
                  {formatRupiah(data.totalExpense)}
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                {data.expenseByCategory.map((c) => (
                  <CategoryBar key={c.name} item={c} tone="danger" />
                ))}
              </div>
            </div>
          </article>

          {/* Mobile breakdown */}
          <section aria-label="Rincian Kategori" className="lg:hidden bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-3">
            <h2 className="font-headline text-title-lg text-on-surface">Rincian Kategori</h2>
            <div className="flex flex-col gap-3">
              {mobileIncome.map((c) => (
                <CategoryBar key={c.name} item={{ ...c, name: `${c.name} (Pemasukan)` }} tone="success" />
              ))}
              {mobileExpense.map((c) => (
                <CategoryBar key={c.name} item={{ ...c, name: `${c.name} (Pengeluaran)` }} tone="danger" />
              ))}
            </div>
          </section>
        </section>

        {/* ---------------- Recent transactions ---------------- */}
        <section aria-labelledby="recent-tx-title" className="flex flex-col gap-gutter-md lg:gap-gutter-md">
          {/* Desktop header */}
          <div className="hidden lg:flex items-center justify-between gap-4">
            <div>
              <h2 id="recent-tx-title" className="font-headline text-headline-md text-on-surface">
                Transaksi Terpublikasi Terbaru
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Klik baris transaksi untuk melihat detail publik yang telah disetujui pengurus.
              </p>
            </div>
            <Link to="/transaksi" className="btn-primary px-5">
              Lihat Semua Transaksi
              <Icon name="arrow_forward" className="text-[18px]" />
            </Link>
          </div>

          {/* Desktop table */}
          <div className="hidden lg:block w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant rounded-md">
            {data.recentTransactions.length === 0 ? (
              <p className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                Belum ada transaksi terpublikasi.
              </p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Tanggal</th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Keterangan</th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Kategori</th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Jenis</th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {data.recentTransactions.map((tx) => {
                    const isIncome = tx.type === 'Pemasukan';
                    return (
                      <tr
                        key={tx.reference}
                        tabIndex={0}
                        role="button"
                        onClick={() => setSelectedTx(tx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedTx(tx);
                          }
                        }}
                        className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                      >
                        <td className="px-5 py-4 whitespace-nowrap text-on-surface-variant font-body text-body-md">
                          {formatDateLong(tx.txDate)}
                        </td>
                        <td className="px-5 py-4 text-on-surface font-title text-title-sm">{tx.description}</td>
                        <td className="px-5 py-4 text-on-surface-variant font-body text-body-md">{tx.category}</td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <TypeBadge type={tx.type} />
                        </td>
                        <td
                          className={`px-5 py-4 text-right whitespace-nowrap font-metric text-title-sm tabular-nums ${
                            isIncome ? 'text-on-success-container' : 'text-on-danger-container'
                          }`}
                        >
                          {formatSigned(tx.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile cards */}
          <div className="lg:hidden flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-on-surface">Transaksi Terbaru</h2>
              <Link
                to="/transaksi"
                className="font-label text-label-lg text-primary underline underline-offset-4 min-h-[44px] inline-flex items-center"
              >
                Lihat Semua
              </Link>
            </div>
            {mobileRecent.length === 0 && (
              <p className="card p-gutter-md text-center font-body text-body-md text-on-surface-variant">
                Belum ada transaksi terpublikasi.
              </p>
            )}
            {mobileRecent.map((tx) => {
              const isIncome = tx.type === 'Pemasukan';
              return (
                <button
                  key={tx.reference}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="w-full text-left bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-2 active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title text-title-sm text-on-surface">{tx.description}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {formatDateLong(tx.txDate)} · {tx.category}
                      </p>
                    </div>
                    <TypeBadge type={tx.type} size="sm" />
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
                    <span className="font-label text-label-sm text-on-surface-variant">Ketuk untuk detail</span>
                    <span
                      className={`font-metric text-title-md tabular-nums ${
                        isIncome ? 'text-on-success-container' : 'text-on-danger-container'
                      }`}
                    >
                      {formatSigned(tx.amount)}
                    </span>
                  </div>
                </button>
              );
            })}
            <Link to="/transaksi" className="btn-primary w-full">
              Lihat Semua Transaksi
              <Icon name="arrow_forward" className="text-[18px]" />
            </Link>
          </div>
        </section>
      </main>

      <TxDetailModal tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </>
  );
}
