import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import { BENDAHARA_ROLE, KETUA_ROLE, type AdminCategory, type AdminOverview, type AdminTransaction, type ApproveResponse, type CreateTransactionPayload } from '../api/types';
import { AdminShell } from '../components/AdminShell';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../context/SubscriptionContext';
import { useToast } from '../context/ToastContext';
import {
  digitsOnly,
  formatDateFromIsoWib,
  formatDateShort,
  formatRupiah,
  formatSigned,
  groupDigits,
} from '../lib/format';

type TxType = 'Pemasukan' | 'Pengeluaran';

interface FormState {
  description: string;
  type: TxType;
  categoryId: number | null;
  amountDigits: string;
  publicNote: string;
}

const EMPTY_FORM: FormState = {
  description: '',
  type: 'Pemasukan',
  categoryId: null,
  amountDigits: '',
  publicNote: '',
};

function sortQueue(items: AdminTransaction[]): AdminTransaction[] {
  return [...items].sort((a, b) => {
    if (a.txDate !== b.txDate) return a.txDate < b.txDate ? 1 : -1;
    return b.id - a.id;
  });
}

function StatusPill({ status }: { status: AdminTransaction['status'] }) {
  return status === 'pending' ? (
    <span className="pill bg-tertiary-container text-on-tertiary-container">Menunggu Persetujuan</span>
  ) : (
    <span className="pill bg-success-container text-on-success-container">Terpublikasi</span>
  );
}

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

export function AdminDashboardPage() {
  const { token, logout, user } = useAuth();
  const { status: subscriptionStatus } = useSubscription();
  const navigate = useNavigate();
  const toast = useToast();

  // Workflow: Bendahara DKM records/submits, Ketua DKM approves & publishes, Admin Sistem monitors.
  // The public demo tenant is read-only for every role.
  const isDemo = !!subscriptionStatus?.isDemo;
  const role = user?.role ?? '';
  const isBendahara = role === BENDAHARA_ROLE;
  const isKetua = role === KETUA_ROLE;
  const canCreate = isBendahara && !isDemo;
  const canApprove = isKetua && !isDemo;

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
        const res = await api.get<AdminOverview>('/admin/overview', token);
        setData(res);
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!silent) setError(errorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, handleUnauthorized],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const queue = useMemo(() => {
    if (!data) return [];
    return sortQueue([...data.pending, ...data.recentPublished]);
  }, [data]);

  // ---------------------------------------------------------------- approve
  const handleApprove = async (tx: AdminTransaction) => {
    if (!token || !canApprove || approvingId !== null) return;
    setApprovingId(tx.id);
    try {
      const res = await api.post<ApproveResponse>(`/admin/transactions/${tx.id}/approve`, undefined, token);
      setData((prev) => {
        if (!prev) return prev;
        const pending = prev.pending.filter((p) => p.id !== tx.id);
        const recentPublished = sortQueue(
          [res.transaction, ...prev.recentPublished.filter((p) => p.id !== tx.id)].filter(
            (p) => p.txDate.slice(0, 7) === res.periodKey,
          ),
        ).slice(0, 12);
        return {
          ...prev,
          pendingCount: res.pendingCount,
          publishedThisMonthCount: res.publishedThisMonthCount,
          closingBalance: res.closingBalance,
          lastPublishedAt: res.lastPublishedAt,
          periodKey: res.periodKey,
          periodLabel: res.periodLabel,
          pending,
          recentPublished,
        };
      });
      toast(`"${tx.description}" disetujui dan berhasil dipublikasikan ke portal publik.`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      toast(errorMessage(err), 'error');
      // Re-sync quietly (e.g. transaction already published from another tab).
      void load(true);
    } finally {
      setApprovingId(null);
    }
  };

  // ---------------------------------------------------------------- add modal
  const openModal = () => {
    if (!canCreate) return;
    const firstIncome = data?.categories.find((c) => c.type === 'Pemasukan');
    setForm({ ...EMPTY_FORM, categoryId: firstIncome?.id ?? null });
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setFormError(null);
  };

  const categoriesForType: AdminCategory[] = useMemo(
    () => (data?.categories ?? []).filter((c) => c.type === form.type),
    [data, form.type],
  );

  const handleTypeChange = (nextType: TxType) => {
    const options = (data?.categories ?? []).filter((c) => c.type === nextType);
    setForm((prev) => ({
      ...prev,
      type: nextType,
      categoryId: options.some((c) => c.id === prev.categoryId) ? prev.categoryId : options[0]?.id ?? null,
    }));
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !canCreate || saving) return;
    setFormError(null);

    const description = form.description.trim();
    if (!description) {
      setFormError('Keterangan publik wajib diisi.');
      return;
    }
    if (description.length > 200) {
      setFormError('Keterangan publik maksimal 200 karakter.');
      return;
    }
    if (form.categoryId == null) {
      setFormError('Pilih kategori transaksi terlebih dahulu.');
      return;
    }
    const amount = Number(form.amountDigits || '0');
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Jumlah harus lebih besar dari nol.');
      return;
    }
    if (form.amountDigits.length > 12) {
      setFormError('Jumlah terlalu besar.');
      return;
    }

    const payload: CreateTransactionPayload = {
      description,
      type: form.type,
      categoryId: form.categoryId,
      amount,
      publicNote: form.publicNote.trim() ? form.publicNote.trim() : null,
    };

    setSaving(true);
    try {
      const created = await api.post<AdminTransaction>('/admin/transactions', payload, token);
      setModalOpen(false);
      setForm(EMPTY_FORM);
      toast(`"${created.description}" tersimpan dan diajukan ke Ketua DKM untuk disetujui.`, 'success');
      await load(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // The skeleton and error branches render inside AdminShell so that the
  // SubscriptionNotice wrapper can replace them with the locked screen when the
  // mosque subscription has ended (the overview API answers 403 in that state).
  const shellSubtitle = user?.mosqueName
    ? `${user.mosqueName}${user.mosqueArea ? ` · ${user.mosqueArea}` : ''}`
    : 'Panel Pengurus';

  // ---------------------------------------------------------------- render
  if (loading && !data) {
    return (
      <AdminShell active="publikasi" subtitle={shellSubtitle}>
        <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg">
          <div className="h-16 lg:h-20 w-full lg:w-2/3 rounded-md bg-surface-container-high animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-gutter-lg">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-28 lg:h-32 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse ${
                  i === 2 ? 'hidden lg:block' : ''
                }`}
              />
            ))}
          </div>
          <div className="h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        </main>
      </AdminShell>
    );
  }

  if (error && !data) {
    return (
      <AdminShell active="publikasi" subtitle={shellSubtitle}>
        <main className="flex-1 flex items-center justify-center px-gutter-md lg:px-gutter-xl py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat panel pengurus</h1>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={() => void load()}>
              <Icon name="refresh" className="text-[18px]" />
              Coba Lagi
            </button>
          </div>
        </main>
      </AdminShell>
    );
  }

  if (!data) return null;

  const mosqueName = data.mosque.name;
  const lastPublishedText = data.lastPublishedAt ? formatDateFromIsoWib(data.lastPublishedAt) : null;
  const pendingCount = data.pendingCount;

  return (
    <AdminShell active="publikasi" subtitle={`${mosqueName} · ${data.mosque.area}`}>
      {/* ================================================================ Main */}
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-xl">
        {/* Page heading */}
        <section
          aria-labelledby="admin-heading"
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-gutter-md lg:gap-gutter-lg"
        >
          <div>
            <div className="hidden lg:flex items-center gap-2 mb-2">
              <span className="pill bg-tertiary-container text-on-tertiary-container">
                <Icon name="verified" className="text-[14px]" />
                Panel Pengurus
              </span>
              {lastPublishedText && (
                <span className="font-body text-body-sm text-on-surface-variant">
                  Publikasi terakhir: {lastPublishedText}
                </span>
              )}
            </div>
            <h1 id="admin-heading" className="font-headline text-headline-sm lg:text-headline-lg text-on-surface">
              <span className="lg:hidden">
                {isDemo
                  ? isBendahara
                    ? 'Panel Demo Bendahara'
                    : isKetua
                      ? 'Panel Demo Ketua'
                      : 'Panel Demo'
                  : isBendahara
                    ? 'Catat Transaksi'
                    : isKetua
                      ? 'Persetujuan Publikasi'
                      : 'Ringkasan Publikasi'}
              </span>
              <span className="hidden lg:inline">
                {isDemo
                  ? isBendahara
                    ? 'Panel Demo Bendahara DKM'
                    : isKetua
                      ? 'Panel Demo Ketua DKM'
                      : 'Ringkasan Publikasi Keuangan'
                  : isBendahara
                    ? 'Catat & Ajukan Transaksi Masjid'
                    : isKetua
                      ? 'Kelola & Setujui Publikasi Keuangan'
                      : 'Ringkasan Publikasi Keuangan'}
              </span>
            </h1>
            <p className="font-body text-body-sm lg:text-body-lg text-on-surface-variant mt-0.5 lg:mt-1 max-w-prose">
              {isDemo ? (
                <>
                  Tampilan contoh alur{' '}
                  {isBendahara
                    ? 'pencatatan transaksi oleh Bendahara DKM'
                    : isKetua
                      ? 'persetujuan dan publikasi oleh Ketua DKM'
                      : 'publikasi keuangan masjid'}
                  . Pada mode demo, seluruh perubahan data dinonaktifkan.
                </>
              ) : (
                <>
                  <span className="lg:hidden">
                    {isBendahara
                      ? 'Ajukan transaksi ke Ketua DKM untuk disetujui.'
                      : isKetua
                        ? 'Tinjau & setujui transaksi agar tampil di portal jamaah.'
                        : 'Pantau antrean dan riwayat publikasi masjid.'}
                  </span>
                  <span className="hidden lg:inline">
                    {isBendahara
                      ? 'Catat transaksi masjid dan ajukan kepada Ketua DKM untuk disetujui sebelum tampil di portal publik jamaah.'
                      : isKetua
                        ? 'Tinjau transaksi yang diajukan Bendahara DKM, lalu setujui dan publikasikan ke portal publik jamaah.'
                        : 'Pantau antrean persetujuan dan transaksi terpublikasi. Pencatatan dilakukan Bendahara DKM dan persetujuan oleh Ketua DKM.'}
                  </span>
                </>
              )}
            </p>
          </div>

          {canCreate && (
            <button type="button" onClick={openModal} className="hidden lg:inline-flex btn-primary px-5 shrink-0">
              <Icon name="add" className="text-[18px]" />
              Catat Transaksi Baru
            </button>
          )}
        </section>

        {/* Mobile summary row */}
        <div className="lg:hidden grid grid-cols-2 gap-3">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Menunggu Persetujuan</span>
            <p className="font-metric text-metric-md text-on-surface tabular-nums mt-1">{data.pendingCount}</p>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Terpublikasi</span>
            <p className="font-metric text-metric-md text-on-success-container tabular-nums mt-1">
              {data.publishedThisMonthCount}
            </p>
          </div>
        </div>

        {/* Mobile add button */}
        {canCreate && (
          <button type="button" onClick={openModal} className="lg:hidden btn-primary w-full">
            <Icon name="add" className="text-[18px]" />
            Catat Transaksi Baru
          </button>
        )}

        {/* Desktop summary cards */}
        <section aria-label="Ringkasan Status Pengurus" className="hidden lg:grid grid-cols-3 gap-gutter-lg items-stretch">
          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Menunggu Persetujuan Publikasi</h2>
              <Icon name="pending_actions" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{data.pendingCount}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                {canApprove ? 'Perlu persetujuan Anda' : 'Menunggu persetujuan Ketua DKM'}
              </p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Terpublikasi Bulan Ini</h2>
              <Icon name="check_circle" className="text-[20px] text-success shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{data.publishedThisMonthCount}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Tampil di portal publik jamaah</p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Total Saldo Kas Masjid</h2>
              <Icon name="account_balance_wallet" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">
                {formatRupiah(data.closingBalance)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">{data.periodLabel}</p>
            </div>
          </article>
        </section>

        {/* Privacy guardrail banner (desktop) */}
        <section
          aria-label="Pengingat Privasi"
          className="hidden lg:flex bg-primary-container border border-outline-variant rounded-md px-5 py-3.5 items-center gap-3 text-on-primary-container"
        >
          <Icon name="shield" className="text-[20px] text-primary shrink-0" />
          <p className="font-body text-body-md">
            Hanya keterangan publik, kategori, dan nominal yang akan tampil di portal jamaah setelah disetujui Ketua
            DKM. Catatan internal dan nama donatur tetap terlindungi.
          </p>
        </section>

        {/* Publication queue */}
        <section id="publikasi" aria-labelledby="queue-heading" className="flex flex-col gap-3 scroll-mt-24">
          <h2 id="queue-heading" className="hidden lg:block font-headline text-headline-sm text-on-surface">
            {isBendahara
              ? 'Transaksi Diajukan & Terpublikasi'
              : isKetua
                ? 'Daftar Transaksi & Persetujuan Publikasi'
                : 'Antrean & Riwayat Publikasi'}
          </h2>

          {/* Desktop table */}
          <div className="hidden lg:block w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant rounded-md">
            {queue.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="inbox" className="text-[24px]" />
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">Belum ada transaksi dalam antrean</h3>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  {isBendahara ? (
                    <>
                      Gunakan tombol &ldquo;Catat Transaksi Baru&rdquo; untuk mengajukan transaksi kepada Ketua DKM.
                    </>
                  ) : isKetua ? (
                    <>
                      Transaksi yang diajukan Bendahara DKM akan muncul di sini untuk ditinjau dan dipublikasikan.
                    </>
                  ) : (
                    <>Belum ada transaksi yang diajukan maupun dipublikasikan bulan ini.</>
                  )}
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Tanggal
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Keterangan Publik
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Kategori
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Jumlah
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {queue.map((tx) => {
                    const isIncome = tx.type === 'Pemasukan';
                    const isPending = tx.status === 'pending';
                    const busy = approvingId === tx.id;
                    return (
                      <tr key={tx.id} className="hover:bg-surface-container-low transition-colors duration-state-change">
                        <td className="px-5 py-4 whitespace-nowrap text-on-surface-variant">
                          <span className="font-body text-body-md">{formatDateShort(tx.txDate)}</span>
                        </td>
                        <td className="px-5 py-4 text-on-surface">
                          <span className="font-title text-title-sm">{tx.description}</span>
                        </td>
                        <td className="px-5 py-4 text-on-surface-variant">
                          <span className="font-body text-body-md">{tx.category}</span>
                        </td>
                        <td
                          className={`px-5 py-4 text-right whitespace-nowrap ${
                            isIncome ? 'text-on-success-container' : 'text-on-danger-container'
                          }`}
                        >
                          <span className="font-metric text-title-sm tabular-nums">{formatSigned(tx.amount)}</span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <StatusPill status={tx.status} />
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          {isPending ? (
                            canApprove ? (
                              <button
                                type="button"
                                onClick={() => void handleApprove(tx)}
                                disabled={approvingId !== null}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-primary text-on-primary rounded hover:bg-secondary font-label text-label-sm transition-colors disabled:opacity-60 disabled:pointer-events-none"
                              >
                                {busy && <Spinner />}
                                {busy ? 'Memproses…' : 'Setujui & Publikasikan'}
                              </button>
                            ) : isDemo ? (
                              <span className="font-label text-label-sm text-on-surface-variant">Mode demo: hanya lihat</span>
                            ) : (
                              <span className="font-label text-label-sm text-on-surface-variant">
                                Menunggu Ketua DKM
                              </span>
                            )
                          ) : (
                            <span className="font-label text-label-sm text-on-surface-variant">Sudah tayang</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile cards */}
          <div aria-label="Daftar Persetujuan" className="lg:hidden flex flex-col gap-3">
            {queue.length === 0 && (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 text-center flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="inbox" className="text-[22px]" />
                </span>
                <h3 className="font-headline text-title-md text-on-surface">Belum ada transaksi dalam antrean</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {isBendahara
                    ? 'Catat transaksi baru untuk diajukan kepada Ketua DKM.'
                    : isKetua
                      ? 'Transaksi yang diajukan Bendahara DKM akan tampil di sini untuk ditinjau.'
                      : 'Belum ada transaksi yang diajukan maupun dipublikasikan bulan ini.'}
                </p>
              </div>
            )}
            {queue.map((tx) => {
              const isIncome = tx.type === 'Pemasukan';
              const isPending = tx.status === 'pending';
              const busy = approvingId === tx.id;
              return (
                <article
                  key={tx.id}
                  className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title text-title-sm text-on-surface">{tx.description}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                        {formatDateShort(tx.txDate)} · {tx.category}
                      </p>
                    </div>
                    <span
                      className={`font-metric text-title-sm tabular-nums whitespace-nowrap ${
                        isIncome ? 'text-on-success-container' : 'text-on-danger-container'
                      }`}
                    >
                      {formatSigned(tx.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-outline-variant">
                    <StatusPill status={tx.status} />
                    {isPending ? (
                      canApprove ? (
                        <button
                          type="button"
                          onClick={() => void handleApprove(tx)}
                          disabled={approvingId !== null}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-primary text-on-primary rounded font-label text-label-sm disabled:opacity-60 disabled:pointer-events-none"
                        >
                          {busy && <Spinner />}
                          {busy ? 'Memproses…' : 'Setujui'}
                        </button>
                      ) : isDemo ? (
                        <span className="font-label text-label-sm text-on-surface-variant">Mode demo: hanya lihat</span>
                      ) : (
                        <span className="font-label text-label-sm text-on-surface-variant">Menunggu Ketua DKM</span>
                      )
                    ) : (
                      <span className="font-label text-label-sm text-on-surface-variant">Sudah tayang</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {pendingCount === 0 && queue.length > 0 && (
            <p className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant">
              <Icon name="check_circle" className="text-[16px] text-success" />
              {canApprove
                ? 'Semua transaksi telah ditinjau. Daftar di atas menampilkan riwayat publikasi terbaru bulan ini.'
                : 'Tidak ada transaksi yang menunggu persetujuan. Daftar di atas menampilkan riwayat publikasi terbaru bulan ini.'}
            </p>
          )}
        </section>
      </main>

      {/* ================================================================ Add modal */}
      <Modal open={modalOpen} onClose={closeModal} labelledBy="add-tx-title" panelClassName="sm:max-w-md">
        <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-3">
            <div>
              <h2 id="add-tx-title" className="font-headline text-title-lg text-on-surface">
                Catat Transaksi Baru
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Transaksi akan diajukan ke Ketua DKM untuk disetujui sebelum tampil di portal publik.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup formulir"
              onClick={closeModal}
              disabled={saving}
              className="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container transition-colors shrink-0 disabled:opacity-50"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>

          <form className="flex flex-col gap-3.5" onSubmit={handleCreate} noValidate>
            {formError && (
              <div
                role="alert"
                className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
              >
                <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="new-desc" className="font-label text-label-md text-on-surface block mb-1">
                Keterangan Publik
              </label>
              <input
                id="new-desc"
                type="text"
                required
                maxLength={200}
                autoFocus
                placeholder="Contoh: Infak Kajian Ahad Pagi"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                disabled={saving}
                className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
              <p className="font-body text-[11px] text-on-surface-variant mt-1">
                Tampil di portal publik. Jangan cantumkan data pribadi donatur.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-type" className="font-label text-label-md text-on-surface block mb-1">
                  Jenis
                </label>
                <select
                  id="new-type"
                  value={form.type}
                  onChange={(e) => handleTypeChange(e.target.value as TxType)}
                  disabled={saving}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                >
                  <option value="Pemasukan">Pemasukan</option>
                  <option value="Pengeluaran">Pengeluaran</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-cat" className="font-label text-label-md text-on-surface block mb-1">
                  Kategori
                </label>
                <select
                  id="new-cat"
                  value={form.categoryId ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, categoryId: Number(e.target.value) || null }))}
                  disabled={saving || categoriesForType.length === 0}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                >
                  {categoriesForType.length === 0 && <option value="">Tidak tersedia</option>}
                  {categoriesForType.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="new-amount" className="font-label text-label-md text-on-surface block mb-1">
                Jumlah (Rp)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-label text-body-md text-on-surface-variant pointer-events-none">
                  Rp
                </span>
                <input
                  id="new-amount"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Contoh: 1.250.000"
                  value={groupDigits(form.amountDigits)}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, amountDigits: digitsOnly(e.target.value).slice(0, 12) }))
                  }
                  disabled={saving}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface tabular-nums placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-note" className="font-label text-label-md text-on-surface block mb-1">
                Catatan Publik <span className="text-on-surface-variant font-normal">(opsional)</span>
              </label>
              <textarea
                id="new-note"
                rows={2}
                maxLength={1000}
                placeholder="Keterangan tambahan yang boleh dibaca publik"
                value={form.publicNote}
                onChange={(e) => setForm((prev) => ({ ...prev, publicNote: e.target.value }))}
                disabled={saving}
                className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60 resize-none"
              />
            </div>

            <button type="submit" className="mt-2 w-full btn-primary px-4" disabled={saving}>
              {saving ? (
                <>
                  <Spinner />
                  Menyimpan…
                </>
              ) : (
                'Ajukan ke Ketua DKM'
              )}
            </button>
          </form>
        </div>
      </Modal>
    </AdminShell>
  );
}
