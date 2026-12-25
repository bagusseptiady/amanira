import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { PublicTransaction, TransactionList } from '../api/types';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { TxDetailModal } from '../components/TxDetailModal';
import { useMosque } from '../context/MosqueContext';
import { formatDateFromIsoWib, formatDateLong, formatMonthShort, formatSigned } from '../lib/format';
import { dataStatusLabel } from '../lib/tenant';

const CATEGORY_ORDER = [
  'Infak Jumat',
  'Infak Harian',
  'Sedekah',
  'Donasi Pembangunan',
  'Operasional',
  'Listrik dan Air',
  'Kebersihan',
  'Kegiatan Keagamaan',
];

type TypeFilter = 'all' | 'Pemasukan' | 'Pengeluaran';

export function TransactionsPage() {
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const [items, setItems] = useState<PublicTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('all');
  const [category, setCategory] = useState('all');
  const [type, setType] = useState<TypeFilter>('all');
  const [selectedTx, setSelectedTx] = useState<PublicTransaction | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftMonth, setDraftMonth] = useState('all');
  const [draftCategory, setDraftCategory] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<TransactionList>(`/mosques/${activeSlug}/transactions`);
      setItems(res.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeSlug]);

  useEffect(() => {
    setSearch('');
    setMonth('all');
    setCategory('all');
    setType('all');
    setSelectedTx(null);
    setSheetOpen(false);
    void load();
  }, [load]);

  const months = useMemo(() => {
    const set = new Set(items.map((t) => t.txDate.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const categories = useMemo(() => {
    const present = new Set(items.map((t) => t.category));
    const ordered = CATEGORY_ORDER.filter((c) => present.has(c));
    const extras = Array.from(present).filter((c) => !CATEGORY_ORDER.includes(c)).sort();
    return [...ordered, ...extras];
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((tx) => {
      if (q) {
        const hay = `${tx.description} ${tx.category} ${tx.reference} ${tx.publicNote ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (month !== 'all' && tx.txDate.slice(0, 7) !== month) return false;
      if (category !== 'all' && tx.category !== category) return false;
      if (type !== 'all' && tx.type !== type) return false;
      return true;
    });
  }, [items, search, month, category, type]);

  const lastPublishedAt = useMemo(() => {
    const times = items
      .map((t) => (t.publishedAt ? new Date(t.publishedAt).getTime() : 0))
      .filter((n) => n > 0);
    if (times.length === 0) return null;
    return new Date(Math.max(...times)).toISOString();
  }, [items]);

  const resetFilters = () => {
    setSearch('');
    setMonth('all');
    setCategory('all');
    setType('all');
  };

  const openSheet = () => {
    setDraftMonth(month);
    setDraftCategory(category);
    setSheetOpen(true);
  };

  const applySheet = () => {
    setMonth(draftMonth);
    setCategory(draftCategory);
    setSheetOpen(false);
  };

  const resetFromSheet = () => {
    resetFilters();
    setDraftMonth('all');
    setDraftCategory('all');
    setSheetOpen(false);
  };

  const activeSheetFilters = (month !== 'all' ? 1 : 0) + (category !== 'all' ? 1 : 0);
  const hasAnyFilter = search.trim() !== '' || month !== 'all' || category !== 'all' || type !== 'all';

  const typePillClass = (value: TypeFilter) =>
    `min-h-[36px] px-3.5 py-1.5 rounded-full font-label text-label-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-state-change ${
      type === value
        ? 'bg-primary text-on-primary'
        : 'bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container'
    }`;

  return (
    <>
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-lg">
        {/* Mobile heading */}
        <section className="lg:hidden flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="pill bg-tertiary-container text-on-tertiary-container">
              <Icon name="verified" className="text-[14px]" />
              {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
            </span>
            {lastPublishedAt && (
              <span className="font-body text-body-sm text-on-surface-variant">
                Diperbarui {formatDateFromIsoWib(lastPublishedAt)}
              </span>
            )}
          </div>
          <h1 className="font-headline text-headline-md text-on-surface">Transaksi Masjid</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Lihat pemasukan dan pengeluaran yang telah dipublikasikan oleh pengurus masjid.
          </p>
        </section>

        {/* Desktop heading */}
        <section className="hidden lg:flex items-end justify-between gap-gutter-lg">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="pill bg-tertiary-container text-on-tertiary-container">
                <Icon name="verified" className="text-[14px]" />
                {dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}
              </span>
              {lastPublishedAt && (
                <span className="font-body text-body-sm text-on-surface-variant">
                  Diperbarui {formatDateFromIsoWib(lastPublishedAt)}
                </span>
              )}
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">Transaksi Masjid</h1>
            <p className="font-body text-body-lg text-on-surface-variant mt-1 max-w-prose">
              Lihat pemasukan dan pengeluaran yang telah dipublikasikan oleh pengurus masjid.
            </p>
          </div>
          <div className="flex items-center gap-4 bg-surface-container-lowest border border-outline-variant rounded-md px-5 py-3 shrink-0">
            <div>
              <span className="font-label text-label-sm text-on-surface-variant block">Total Terpublikasi</span>
              <span className="font-metric text-title-md text-on-surface tabular-nums">
                {loading ? '…' : `${filtered.length} Transaksi`}
              </span>
            </div>
          </div>
        </section>

        {error && (
          <div className="card p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h2 className="font-headline text-title-lg text-on-surface">Gagal memuat transaksi</h2>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={() => void load()}>
              <Icon name="refresh" className="text-[18px]" />
              Coba Lagi
            </button>
          </div>
        )}

        {!error && (
          <>
            {/* Mobile controls */}
            <section aria-label="Filter Transaksi" className="lg:hidden flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Icon
                    name="search"
                    className="text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari keterangan…"
                    aria-label="Cari keterangan transaksi"
                    className="w-full min-h-[44px] pl-10 pr-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={openSheet}
                  className="relative inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-surface-container-lowest border border-outline-variant rounded-input font-label text-label-lg text-on-surface hover:bg-surface-container transition-colors shrink-0"
                >
                  <Icon name="tune" className="text-[18px]" />
                  Filter
                  {activeSheetFilters > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-on-primary text-[10px] font-semibold">
                      {activeSheetFilters}
                    </span>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4" role="group" aria-label="Jenis transaksi">
                <button type="button" className={typePillClass('all')} onClick={() => setType('all')}>
                  Semua
                </button>
                <button type="button" className={typePillClass('Pemasukan')} onClick={() => setType('Pemasukan')}>
                  <Icon name="arrow_downward" className="text-[15px] text-success" />
                  Pemasukan
                </button>
                <button type="button" className={typePillClass('Pengeluaran')} onClick={() => setType('Pengeluaran')}>
                  <Icon name="arrow_upward" className="text-[15px] text-danger" />
                  Pengeluaran
                </button>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Menampilkan {filtered.length} dari {items.length} transaksi terpublikasi
              </p>
            </section>

            {/* Desktop filter card */}
            <section aria-label="Filter Transaksi" className="hidden lg:flex card p-gutter-lg flex-col gap-4">
              <div className="grid grid-cols-12 gap-4 items-end">
                <div className="col-span-5">
                  <label htmlFor="search-input" className="font-label text-label-md text-on-surface block mb-1.5">
                    Cari Keterangan
                  </label>
                  <div className="relative">
                    <Icon
                      name="search"
                      className="text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                    />
                    <input
                      id="search-input"
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Contoh: Infak Jumat, listrik, sedekah..."
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                    />
                  </div>
                </div>
                <div className="col-span-3">
                  <label htmlFor="date-filter" className="font-label text-label-md text-on-surface block mb-1.5">
                    Rentang Tanggal
                  </label>
                  <select
                    id="date-filter"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-full min-h-[44px] pl-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                  >
                    <option value="all">Semua Tanggal</option>
                    {months.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthShort(m)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3">
                  <label htmlFor="category-filter" className="font-label text-label-md text-on-surface block mb-1.5">
                    Kategori
                  </label>
                  <select
                    id="category-filter"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[44px] pl-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                  >
                    <option value="all">Semua Kategori</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={resetFilters}
                    disabled={!hasAnyFilter}
                    className="min-h-[44px] px-3 py-2 text-secondary rounded hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-outline-variant">
                <div className="flex items-center gap-2" role="group" aria-label="Jenis transaksi">
                  <span className="font-label text-label-md text-on-surface-variant mr-1">Jenis:</span>
                  <button type="button" className={typePillClass('all')} onClick={() => setType('all')}>
                    Semua
                  </button>
                  <button type="button" className={typePillClass('Pemasukan')} onClick={() => setType('Pemasukan')}>
                    <Icon name="arrow_downward" className="text-[15px] text-success" />
                    Pemasukan
                  </button>
                  <button
                    type="button"
                    className={typePillClass('Pengeluaran')}
                    onClick={() => setType('Pengeluaran')}
                  >
                    <Icon name="arrow_upward" className="text-[15px] text-danger" />
                    Pengeluaran
                  </button>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Menampilkan {filtered.length} dari {items.length} transaksi terpublikasi
                </p>
              </div>
            </section>

            {/* Results */}
            <section aria-label="Daftar Transaksi" className="flex flex-col gap-3">
              {loading ? (
                <div className="flex flex-col gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-24 lg:h-16 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse"
                    />
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 lg:p-12 text-center flex flex-col items-center gap-3">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                    <Icon name="search_off" className="text-[24px]" />
                  </span>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Belum ada transaksi yang sesuai dengan filter ini
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant max-w-md">
                    Coba ubah kata kunci pencarian, kategori, atau rentang tanggal untuk melihat catatan keuangan yang
                    telah dipublikasikan.
                  </p>
                  <button type="button" className="btn-primary mt-2 px-5" onClick={resetFilters}>
                    Reset Filter
                  </button>
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden lg:block w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant rounded-md">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-surface-container-low border-b border-outline-variant">
                        <tr>
                          <th scope="col" aria-sort="descending" className="px-5 py-3.5 text-on-surface">
                            <span className="font-label text-label-md inline-flex items-center gap-1">
                              Tanggal
                              <Icon name="arrow_downward" className="text-[16px]" />
                            </span>
                          </th>
                          <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Keterangan</th>
                          <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Kategori</th>
                          <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">Jenis</th>
                          <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">Jumlah</th>
                          <th scope="col" className="px-5 py-3.5 text-right">
                            <span className="sr-only">Detail</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant">
                        {filtered.map((tx) => {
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
                                <span
                                  className={`pill px-3 py-1 ${
                                    isIncome
                                      ? 'bg-success-container text-on-success-container'
                                      : 'bg-danger-container text-on-danger-container'
                                  }`}
                                >
                                  <Icon
                                    name={isIncome ? 'arrow_downward' : 'arrow_upward'}
                                    className="text-[14px]"
                                  />
                                  {tx.type}
                                </span>
                              </td>
                              <td
                                className={`px-5 py-4 text-right whitespace-nowrap font-metric text-title-sm tabular-nums ${
                                  isIncome ? 'text-on-success-container' : 'text-on-danger-container'
                                }`}
                              >
                                {formatSigned(tx.amount)}
                              </td>
                              <td className="px-5 py-4 text-right whitespace-nowrap">
                                <Icon name="chevron_right" className="text-[18px] text-on-surface-variant" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}
                  <div className="lg:hidden flex flex-col gap-3">
                    {filtered.map((tx) => {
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
                              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                                {formatDateLong(tx.txDate)} · {tx.category}
                              </p>
                            </div>
                            <span
                              className={`pill px-2.5 py-0.5 shrink-0 ${
                                isIncome
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-danger-container text-on-danger-container'
                              }`}
                            >
                              <Icon name={isIncome ? 'arrow_downward' : 'arrow_upward'} className="text-[13px]" />
                              {tx.type}
                            </span>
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
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>

      {/* Mobile filter bottom sheet */}
      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} labelledBy="filter-sheet-title">
        <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
          <header className="flex items-center justify-between gap-3">
            <h2 id="filter-sheet-title" className="font-headline text-title-lg text-on-surface">
              Filter Transaksi
            </h2>
            <button
              type="button"
              aria-label="Tutup filter"
              onClick={() => setSheetOpen(false)}
              className="p-1.5 -m-1.5 rounded text-on-surface-variant hover:bg-surface-container transition-colors"
            >
              <Icon name="close" className="text-[22px]" />
            </button>
          </header>
          <div className="flex flex-col gap-3.5">
            <div>
              <label htmlFor="sheet-date-filter" className="field-label">
                Rentang Tanggal
              </label>
              <select
                id="sheet-date-filter"
                value={draftMonth}
                onChange={(e) => setDraftMonth(e.target.value)}
                className="field-input !bg-surface-container-low"
              >
                <option value="all">Semua Tanggal</option>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthShort(m)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sheet-category-filter" className="field-label">
                Kategori
              </label>
              <select
                id="sheet-category-filter"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value)}
                className="field-input !bg-surface-container-low"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button type="button" className="btn-secondary" onClick={resetFromSheet}>
              Reset Filter
            </button>
            <button type="button" className="btn-primary" onClick={applySheet}>
              Terapkan
            </button>
          </div>
        </div>
      </Modal>

      <TxDetailModal tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </>
  );
}
