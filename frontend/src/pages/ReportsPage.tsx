import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { CategoryAmount, Report, ReportOptions } from '../api/types';
import { Icon } from '../components/Icon';
import { useMosque } from '../context/MosqueContext';
import { useToast } from '../context/ToastContext';
import { formatDateFromIsoWib, formatRupiah, formatSigned } from '../lib/format';
import { dataStatusLabel } from '../lib/tenant';

type ReportMode = 'monthly' | 'annual';

function CategoryCard({
  title,
  total,
  items,
  tone,
  showPercent = true,
}: {
  title: string;
  total: number;
  items: CategoryAmount[];
  tone: 'success' | 'danger';
  showPercent?: boolean;
}) {
  const totalClass = tone === 'success' ? 'text-on-success-container' : 'text-on-danger-container';
  const barClass = tone === 'success' ? 'bg-success' : 'bg-danger';
  return (
    <div className="bg-surface-container-lowest lg:border lg:border-outline-variant lg:rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-3 lg:gap-4">
      <div className="flex items-center justify-between border-b border-outline-variant pb-2 lg:pb-3">
        <div className="flex items-center gap-2">
          <Icon name={tone === 'success' ? 'arrow_downward' : 'arrow_upward'} className={`text-[18px] ${tone === 'success' ? 'text-success' : 'text-danger'}`} />
          <h3 className="font-headline text-title-md text-on-surface">{title}</h3>
        </div>
        <span className={`font-metric text-title-sm tabular-nums ${totalClass}`}>{formatRupiah(total)}</span>
      </div>
      {items.length === 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant">Belum ada transaksi pada periode ini.</p>
      ) : (
        <div className="flex flex-col gap-2.5 lg:gap-3">
          {items.map((c) => (
            <div key={c.name}>
              <div className="flex justify-between gap-3 text-body-sm mb-1">
                <span className="text-on-surface truncate">{c.name}</span>
                <span className="font-metric tabular-nums text-on-surface whitespace-nowrap">
                  {formatRupiah(c.amount)}
                  {showPercent && <span className="text-on-surface-variant"> ({c.percent}%)</span>}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                <div
                  className={`h-2 rounded-full progress-bar ${barClass}`}
                  style={{ width: `${Math.min(100, Math.max(c.amount > 0 ? 3 : 0, c.percent))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CashflowSection({ report }: { report: Report }) {
  return (
    <section aria-label="Tabel Ringkasan Laporan" className="flex flex-col gap-3">
      <h3 className="font-headline text-title-lg text-on-surface">{report.cashflowTitle}</h3>

      {/* Desktop table */}
      <div className="hidden lg:block w-full overflow-x-auto border border-outline-variant rounded-md">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-container-low border-b border-outline-variant">
            <tr>
              <th scope="col" className="px-5 py-3 font-label text-label-md text-on-surface-variant">Bulan</th>
              <th scope="col" className="px-5 py-3 font-label text-label-md text-on-surface-variant text-right">Saldo Awal</th>
              <th scope="col" className="px-5 py-3 font-label text-label-md text-on-surface-variant text-right">Pemasukan</th>
              <th scope="col" className="px-5 py-3 font-label text-label-md text-on-surface-variant text-right">Pengeluaran</th>
              <th scope="col" className="px-5 py-3 font-label text-label-md text-on-surface-variant text-right">Saldo Akhir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {report.cashflow.map((p) => (
              <tr key={p.periodKey} className={p.periodKey === report.periodKey ? 'bg-primary-container/40' : undefined}>
                <td className="px-5 py-3.5 text-on-surface font-title text-title-sm whitespace-nowrap">{p.label}</td>
                <td className="px-5 py-3.5 text-right text-on-surface-variant font-metric text-body-md tabular-nums whitespace-nowrap">
                  {formatRupiah(p.openingBalance)}
                </td>
                <td className="px-5 py-3.5 text-right text-on-success-container font-metric text-body-md tabular-nums whitespace-nowrap">
                  {formatSigned(p.income)}
                </td>
                <td className="px-5 py-3.5 text-right text-on-danger-container font-metric text-body-md tabular-nums whitespace-nowrap">
                  {formatSigned(-p.expense)}
                </td>
                <td className="px-5 py-3.5 text-right text-on-surface font-metric text-title-sm tabular-nums whitespace-nowrap">
                  {formatRupiah(p.closingBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile list */}
      <div className="lg:hidden flex flex-col gap-2.5">
        {report.cashflow.map((p) => (
          <div
            key={p.periodKey}
            className={`border rounded-md p-3 ${
              p.periodKey === report.periodKey
                ? 'bg-primary-container/50 border-secondary/20'
                : 'bg-surface-container-low border-outline-variant'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant/80">
              <span className="font-title text-title-sm text-on-surface">{p.label}</span>
              <span className="font-metric text-title-sm text-on-surface tabular-nums">{formatRupiah(p.closingBalance)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div>
                <span className="font-label text-[10px] text-on-surface-variant block">Saldo Awal</span>
                <span className="font-metric text-body-sm text-on-surface tabular-nums">{formatRupiah(p.openingBalance)}</span>
              </div>
              <div>
                <span className="font-label text-[10px] text-on-surface-variant block">Pemasukan</span>
                <span className="font-metric text-body-sm text-on-success-container tabular-nums">+{formatRupiah(p.income)}</span>
              </div>
              <div className="text-right">
                <span className="font-label text-[10px] text-on-surface-variant block">Pengeluaran</span>
                <span className="font-metric text-body-sm text-on-danger-container tabular-nums">-{formatRupiah(p.expense)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ReportSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-md lg:gap-gutter-xl">
      <div className="lg:card lg:p-gutter-xl h-64 lg:h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md lg:gap-gutter-lg">
        <div className="h-56 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        <div className="h-56 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
      </div>
    </div>
  );
}

export function ReportsPage() {
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = useRef({
    mode: searchParams.get('mode'),
    period: searchParams.get('period'),
  });

  const [options, setOptions] = useState<ReportOptions | null>(null);
  const [mode, setMode] = useState<ReportMode>('monthly');
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Load options when mosque changes
  useEffect(() => {
    let cancelled = false;
    setOptions(null);
    setPeriodKey(null);
    setReport(null);
    setError(null);
    const q = initialQuery.current;
    api
      .get<ReportOptions>(`/mosques/${activeSlug}/reports`)
      .then((opts) => {
        if (cancelled) return;
        setOptions(opts);
        const wantMode: ReportMode =
          q.mode === 'tahunan' || q.mode === 'annual' ? 'annual' : 'monthly';
        const list = wantMode === 'annual' ? opts.annual : opts.monthly;
        let chosen = list[0]?.periodKey ?? null;
        if (wantMode === 'monthly') {
          if (q.period && opts.monthly.some((p) => p.periodKey === q.period)) chosen = q.period;
          else if (opts.defaultPeriodKey && opts.monthly.some((p) => p.periodKey === opts.defaultPeriodKey))
            chosen = opts.defaultPeriodKey;
        } else if (q.period && opts.annual.some((p) => p.periodKey === q.period)) {
          chosen = q.period;
        }
        setMode(wantMode);
        setPeriodKey(chosen);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err));
          setLoadingReport(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  // Load report when mode/period ready
  useEffect(() => {
    if (!periodKey) return;
    let cancelled = false;
    setLoadingReport(true);
    setError(null);
    api
      .get<Report>(`/mosques/${activeSlug}/reports/${mode}/${periodKey}`)
      .then((r) => {
        if (!cancelled) setReport(r);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err));
          setReport(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingReport(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug, mode, periodKey, reloadTick]);

  // Keep URL in sync (shareable / reload-safe)
  useEffect(() => {
    if (!periodKey) return;
    setSearchParams(
      { mode: mode === 'annual' ? 'tahunan' : 'bulanan', period: periodKey },
      { replace: true },
    );
  }, [mode, periodKey, setSearchParams]);

  const periods = useMemo(
    () => (mode === 'annual' ? options?.annual ?? [] : options?.monthly ?? []),
    [mode, options],
  );

  const changeMode = (next: ReportMode) => {
    if (next === mode || !options) return;
    const list = next === 'annual' ? options.annual : options.monthly;
    if (list.length === 0) return;
    let nextPeriod = list[0].periodKey;
    if (next === 'monthly') {
      const def = options.monthly.find((p) => p.periodKey === options.defaultPeriodKey);
      nextPeriod = def ? def.periodKey : list[0].periodKey;
    }
    setMode(next);
    setPeriodKey(nextPeriod);
  };

  const downloadReport = useCallback(async () => {
    if (!report) return;
    try {
      // Muat pustaka PDF hanya saat diperlukan agar bundel awal tetap ringan.
      const { downloadReportPdf } = await import('../lib/reportPdf');
      downloadReportPdf(report);
      toast(`Laporan ${report.documentNumber} berhasil diunduh (PDF).`, 'success');
    } catch {
      toast('Gagal mengunduh laporan. Silakan coba lagi.', 'error');
    }
  }, [report, toast]);

  const mosqueName = report?.mosqueName ?? activeMosque?.name ?? 'Masjid';
  const publishedDate = report ? formatDateFromIsoWib(report.publishedAt) : null;
  const rangeLine = report ? report.periodLine.split('Periode: ')[1] ?? report.periodLine : '';
  const tabClass = (active: boolean) =>
    `min-h-[36px] px-4 py-1.5 rounded font-label text-label-md transition-colors duration-state-change ${
      active ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
    }`;

  return (
    <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-lg">
      {/* Mobile heading & controls */}
      <section className="lg:hidden flex flex-col gap-3">
        <div>
          <span className="pill bg-tertiary-container text-on-tertiary-container mb-1.5">
            <Icon name="verified" className="text-[14px]" />
            {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
          </span>
          <h1 className="font-headline text-headline-md text-on-surface">Laporan Keuangan</h1>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            {publishedDate ? `Diperbarui ${publishedDate} · ${mosqueName}` : `Ringkasan resmi ${mosqueName}`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div role="tablist" aria-label="Jenis laporan" className="grid grid-cols-2 p-1 bg-surface-container border border-outline-variant rounded">
            <button type="button" role="tab" aria-selected={mode === 'monthly'} className={tabClass(mode === 'monthly')} onClick={() => changeMode('monthly')}>
              Bulanan
            </button>
            <button type="button" role="tab" aria-selected={mode === 'annual'} className={tabClass(mode === 'annual')} onClick={() => changeMode('annual')}>
              Tahunan
            </button>
          </div>
          <select
            aria-label="Pilih periode"
            value={periodKey ?? ''}
            onChange={(e) => setPeriodKey(e.target.value)}
            disabled={periods.length === 0}
            className="min-h-[44px] pl-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-input font-label text-label-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          >
            {periods.length === 0 && <option value="">Memuat…</option>}
            {periods.map((p) => (
              <option key={p.periodKey} value={p.periodKey}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-primary w-full" onClick={downloadReport} disabled={!report || loadingReport}>
          <Icon name="download" className="text-[18px]" />
          Unduh Laporan
        </button>
      </section>

      {/* Desktop heading & controls */}
      <section className="hidden lg:flex flex-wrap items-end justify-between gap-gutter-lg">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="pill bg-tertiary-container text-on-tertiary-container">
              <Icon name="verified" className="text-[14px]" />
              {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
            </span>
            {publishedDate && (
              <span className="font-body text-body-sm text-on-surface-variant">Tanggal Publikasi: {publishedDate}</span>
            )}
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">Laporan Keuangan Masjid</h1>
          <p className="font-body text-body-lg text-on-surface-variant mt-1 max-w-prose">
            Ringkasan resmi pemasukan, pengeluaran, dan posisi saldo {mosqueName} yang telah disetujui pengurus.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div role="tablist" aria-label="Jenis laporan" className="inline-flex p-1 bg-surface-container border border-outline-variant rounded">
            <button type="button" role="tab" aria-selected={mode === 'monthly'} className={tabClass(mode === 'monthly')} onClick={() => changeMode('monthly')}>
              Bulanan
            </button>
            <button type="button" role="tab" aria-selected={mode === 'annual'} className={tabClass(mode === 'annual')} onClick={() => changeMode('annual')}>
              Tahunan
            </button>
          </div>
          <label htmlFor="report-period-select" className="sr-only">
            Pilih periode laporan
          </label>
          <select
            id="report-period-select"
            value={periodKey ?? ''}
            onChange={(e) => setPeriodKey(e.target.value)}
            disabled={periods.length === 0}
            className="min-h-[44px] pl-3.5 py-2 bg-surface-container-lowest border border-outline-variant rounded-input font-label text-label-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          >
            {periods.length === 0 && <option value="">Memuat…</option>}
            {periods.map((p) => (
              <option key={p.periodKey} value={p.periodKey}>
                {p.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn-primary px-5" onClick={downloadReport} disabled={!report || loadingReport}>
            <Icon name="download" className="text-[18px]" />
            Unduh Laporan
          </button>
        </div>
      </section>

      {/* Report body */}
      {error && !loadingReport ? (
        <div className="card p-gutter-lg text-center flex flex-col items-center gap-3">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
            <Icon name="error" className="text-[26px]" />
          </span>
          <h2 className="font-headline text-title-lg text-on-surface">Gagal memuat laporan</h2>
          <p className="font-body text-body-md text-on-surface-variant">{error}</p>
          <button type="button" className="btn-primary" onClick={() => setReloadTick((t) => t + 1)}>
            <Icon name="refresh" className="text-[18px]" />
            Coba Lagi
          </button>
        </div>
      ) : loadingReport || !report ? (
        <ReportSkeleton />
      ) : (
        <>
          {/* -------- Mobile report -------- */}
          <div className="lg:hidden flex flex-col gap-gutter-md">
            <section aria-label="Ringkasan Saldo" className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-3">
              <div className="border-b border-outline-variant pb-2.5">
                <h2 className="font-headline text-title-md text-on-surface">Periode {report.label}</h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {rangeLine} · Disetujui Pengurus
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-sm text-on-surface-variant block">Saldo Awal</span>
                  <span className="font-metric text-title-md text-on-surface tabular-nums mt-0.5 block">
                    {formatRupiah(report.openingBalance)}
                  </span>
                </div>
                <div className="bg-primary text-on-primary rounded p-3">
                  <span className="font-label text-label-sm text-on-primary/85 block">Saldo Akhir</span>
                  <span className="font-metric text-title-md text-on-primary tabular-nums mt-0.5 block">
                    {formatRupiah(report.closingBalance)}
                  </span>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-sm text-on-surface-variant block">Total Pemasukan</span>
                  <span className="font-metric text-title-md text-on-success-container tabular-nums mt-0.5 block">
                    {formatSigned(report.totalIncome)}
                  </span>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-sm text-on-surface-variant block">Total Pengeluaran</span>
                  <span className="font-metric text-title-md text-on-danger-container tabular-nums mt-0.5 block">
                    {formatSigned(-report.totalExpense)}
                  </span>
                </div>
              </div>
              <p className="font-body text-[11px] text-on-surface-variant">
                {report.txCount} transaksi terpublikasi · {report.documentNumber}
              </p>
            </section>

            <CategoryCard title="Pemasukan per Kategori" total={report.totalIncome} items={report.incomeByCategory} tone="success" showPercent={false} />
            <CategoryCard title="Pengeluaran per Kategori" total={report.totalExpense} items={report.expenseByCategory} tone="danger" showPercent={false} />

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <CashflowSection report={report} />
            </div>

            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
              <p className="flex items-start gap-2 font-body text-body-sm text-on-surface-variant">
                <Icon name="verified_user" className="text-[18px] text-success shrink-0" />
                <span>
                  Disetujui oleh {report.approvedByName} ({report.approvedByRole}) pada {publishedDate}.
                </span>
              </p>
              <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-2 font-body text-[11px] text-on-surface-variant">
                <span>Disusun melalui platform AMANIRA.</span>
                <span className="font-metric">{report.documentNumber}</span>
              </div>
            </section>
          </div>

          {/* -------- Desktop report sheet -------- */}
          <article className="hidden lg:flex bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-xl flex-col gap-gutter-xl">
            <header className="flex items-start justify-between gap-4 border-b border-outline-variant pb-gutter-lg">
              <div>
                <p className="font-label text-label-md text-secondary uppercase tracking-wider">Dokumen Publikasi Resmi</p>
                <h2 className="font-headline text-headline-md text-on-surface mt-1">{report.sheetTitle}</h2>
                <p className="font-body text-body-md text-on-surface-variant mt-0.5">{report.periodLine}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="font-label text-label-sm text-on-surface-variant block">Status Publikasi</span>
                <span className="pill bg-success-container text-on-success-container mt-1 px-3 py-1">
                  <Icon name="check_circle" className="text-[14px]" />
                  Disetujui Pengurus
                </span>
              </div>
            </header>

            <section aria-label="Ringkasan Saldo Laporan" className="grid grid-cols-4 gap-gutter-md items-stretch">
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2">
                <span className="font-label text-label-md text-on-surface-variant">Saldo Awal</span>
                <p className="font-metric text-metric-md text-on-surface tabular-nums">{formatRupiah(report.openingBalance)}</p>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface-variant">Total Pemasukan</span>
                  <Icon name="arrow_downward" className="text-[16px] text-success" />
                </div>
                <p className="font-metric text-metric-md text-on-success-container tabular-nums">{formatSigned(report.totalIncome)}</p>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface-variant">Total Pengeluaran</span>
                  <Icon name="arrow_upward" className="text-[16px] text-danger" />
                </div>
                <p className="font-metric text-metric-md text-on-danger-container tabular-nums">{formatSigned(-report.totalExpense)}</p>
              </div>
              <div className="bg-primary text-on-primary rounded-md p-gutter-md flex flex-col justify-between gap-2">
                <span className="font-label text-label-md text-on-primary/85">Saldo Akhir</span>
                <p className="font-metric text-metric-md text-on-primary tabular-nums">{formatRupiah(report.closingBalance)}</p>
              </div>
            </section>

            <section aria-label="Rincian Laporan" className="grid grid-cols-12 gap-gutter-lg">
              <div className="col-span-6">
                <CategoryCard title="Pemasukan per Kategori" total={report.totalIncome} items={report.incomeByCategory} tone="success" />
              </div>
              <div className="col-span-6">
                <CategoryCard title="Pengeluaran per Kategori" total={report.totalExpense} items={report.expenseByCategory} tone="danger" />
              </div>
            </section>

            <CashflowSection report={report} />

            <footer className="pt-4 border-t border-outline-variant flex items-center justify-between gap-4 font-body text-body-sm text-on-surface-variant">
              <span>
                Disusun oleh Pengurus Keuangan {report.mosqueName} melalui platform AMANIRA.
                <span className="block text-body-sm/relaxed">
                  Disetujui oleh {report.approvedByName} ({report.approvedByRole}) · {report.txCount} transaksi terpublikasi
                </span>
              </span>
              <span className="font-metric whitespace-nowrap">Nomor Dokumen: {report.documentNumber}</span>
            </footer>
          </article>
        </>
      )}
    </main>
  );
}
