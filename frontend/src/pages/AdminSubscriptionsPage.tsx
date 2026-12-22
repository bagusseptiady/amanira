import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import type {
  ActivateOrderResponse,
  AdminMosque,
  BillingCycle,
  SubscriptionOrder,
  UpdateOrderPayload,
} from '../api/types';
import { AdminShell } from '../components/AdminShell';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import {
  formatSubscriptionDate,
  subscriptionStateLabel,
  subscriptionStatePillClass,
} from '../components/SubscriptionNotices';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { digitsOnly, formatDateFromIsoWib, formatRupiah, groupDigits } from '../lib/format';
import { detectTenant, tenantSiteUrl } from '../lib/tenant';

type FilterKey = 'all' | 'pending' | 'contacted' | 'paid' | 'activated' | 'closed';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'pending', label: 'Baru' },
  { key: 'contacted', label: 'Dihubungi' },
  { key: 'paid', label: 'Sudah Bayar' },
  { key: 'activated', label: 'Aktif' },
  { key: 'closed', label: 'Ditolak / Batal' },
];

const STATUS_LABEL: Record<string, string> = {
  pending: 'Baru',
  contacted: 'Dihubungi',
  paid: 'Sudah Bayar',
  activated: 'Aktif',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
};

function orderStatusPillClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'bg-tertiary-container text-on-tertiary-container';
    case 'contacted':
      return 'bg-primary-container text-on-primary-container';
    case 'paid':
      return 'bg-success-container text-on-success-container';
    case 'activated':
      return 'bg-success-container text-on-success-container';
    case 'rejected':
      return 'bg-danger-container text-on-danger-container';
    default:
      return 'bg-surface-container text-on-surface-variant';
  }
}

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

function matchesFilter(order: SubscriptionOrder, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'closed') return order.status === 'rejected' || order.status === 'cancelled';
  return order.status === filter;
}

export function AdminSubscriptionsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const tenant = detectTenant();

  const [orders, setOrders] = useState<SubscriptionOrder[] | null>(null);
  const [mosques, setMosques] = useState<AdminMosque[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const [detail, setDetail] = useState<SubscriptionOrder | null>(null);
  const [detailStatus, setDetailStatus] = useState('');
  const [detailNotes, setDetailNotes] = useState('');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [savingDetail, setSavingDetail] = useState(false);

  const [activateTarget, setActivateTarget] = useState<SubscriptionOrder | null>(null);
  const [activateMode, setActivateMode] = useState<'create' | 'existing'>('create');
  const [existingMosqueId, setExistingMosqueId] = useState<number | ''>('');
  const [openingDigits, setOpeningDigits] = useState('');
  const [activateError, setActivateError] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  const handleUnauthorized = useCallback(() => {
    logout();
    window.location.assign('/pengurus/login');
  }, [logout]);

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [orderRows, mosqueRows] = await Promise.all([
          api.get<SubscriptionOrder[]>('/admin/subscription/orders', token),
          api.get<AdminMosque[]>('/admin/mosques', token),
        ]);
        setOrders(orderRows);
        setMosques(mosqueRows.filter((m) => !m.subscription.isDemo));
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

  const counts = useMemo(() => {
    const list = orders ?? [];
    return {
      total: list.length,
      pending: list.filter((o) => o.status === 'pending').length,
      inProgress: list.filter((o) => o.status === 'contacted' || o.status === 'paid').length,
      activated: list.filter((o) => o.status === 'activated').length,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (orders ?? []).filter((o) => {
      if (!matchesFilter(o, filter)) return false;
      if (!q) return true;
      return [o.orderNumber, o.mosqueName, o.contactName, o.contactEmail, o.contactPhone, o.area]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [orders, filter, query]);

  const portalHref = (slug: string) =>
    tenant.mode === 'central' ? tenantSiteUrl(tenant, slug) : `/?mosque=${encodeURIComponent(slug)}`;

  const openDetail = (order: SubscriptionOrder) => {
    setDetail(order);
    setDetailStatus(order.status);
    setDetailNotes(order.adminNotes ?? '');
    setDetailError(null);
  };

  const closeDetail = () => {
    if (savingDetail) return;
    setDetail(null);
    setDetailError(null);
  };

  const saveDetail = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !detail || savingDetail) return;
    setDetailError(null);

    const notes = detailNotes.trim();
    if (notes.length > 1000) {
      setDetailError('Catatan admin maksimal 1000 karakter.');
      return;
    }

    const payload: UpdateOrderPayload =
      detail.status === 'activated'
        ? { adminNotes: notes || null }
        : { status: detailStatus, adminNotes: notes || null };

    setSavingDetail(true);
    try {
      const updated = await api.put<SubscriptionOrder>(`/admin/subscription/orders/${detail.id}`, payload, token);
      setOrders((prev) => (prev ?? []).map((o) => (o.id === updated.id ? updated : o)));
      setDetail(null);
      toast(`Order ${updated.orderNumber} berhasil diperbarui.`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setDetailError(errorMessage(err));
    } finally {
      setSavingDetail(false);
    }
  };

  const openActivate = (order: SubscriptionOrder) => {
    setActivateTarget(order);
    setActivateMode('create');
    setExistingMosqueId('');
    setOpeningDigits('');
    setActivateError(null);
  };

  const closeActivate = () => {
    if (activating) return;
    setActivateTarget(null);
    setActivateError(null);
  };

  const confirmActivate = async () => {
    if (!token || !activateTarget || activating) return;
    setActivateError(null);

    if (activateMode === 'existing' && existingMosqueId === '') {
      setActivateError('Pilih masjid yang akan diaktifkan.');
      return;
    }
    if (openingDigits.length > 12) {
      setActivateError('Saldo awal terlalu besar.');
      return;
    }
    const opening = activateMode === 'create' && openingDigits ? Number(openingDigits) : null;
    if (opening != null && (!Number.isFinite(opening) || opening < 0)) {
      setActivateError('Saldo awal tidak boleh negatif.');
      return;
    }

    setActivating(true);
    try {
      const res = await api.post<ActivateOrderResponse>(
        `/admin/subscription/orders/${activateTarget.id}/activate`,
        {
          createMosque: activateMode === 'create',
          mosqueId: activateMode === 'existing' ? Number(existingMosqueId) : null,
          openingBalance: opening,
        },
        token,
      );
      setOrders((prev) => (prev ?? []).map((o) => (o.id === res.order.id ? res.order : o)));
      setActivateTarget(null);
      toast(
        `Langganan ${res.mosqueName} diaktifkan (${subscriptionStateLabel(res.subscription)}).`,
        'success',
      );
      // Refresh mosque list so a later activation sees the new subscription state.
      void load(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setActivateError(errorMessage(err));
    } finally {
      setActivating(false);
    }
  };

  if (loading && !orders) {
    return (
      <AdminShell active="langganan" subtitle="Administrasi Sistem">
        <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg">
          <div className="h-16 lg:h-20 w-full lg:w-2/3 rounded-md bg-surface-container-high animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-gutter-lg">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-24 lg:h-28 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse ${
                  i > 1 ? 'hidden lg:block' : ''
                }`}
              />
            ))}
          </div>
          <div className="h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        </main>
      </AdminShell>
    );
  }

  if (error && !orders) {
    return (
      <AdminShell active="langganan" subtitle="Administrasi Sistem">
        <main className="flex-1 flex items-center justify-center px-gutter-md py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat order langganan</h1>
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

  const list = orders ?? [];
  const activeExisting = mosques;

  return (
    <AdminShell active="langganan" subtitle="Administrasi Sistem">
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-xl">
        <section
          aria-labelledby="orders-heading"
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-gutter-md"
        >
          <div>
            <div className="hidden lg:flex items-center gap-2 mb-2">
              <span className="pill bg-tertiary-container text-on-tertiary-container">
                <Icon name="shopping_cart_checkout" className="text-[14px]" />
                Langganan
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {counts.total} order tercatat
              </span>
            </div>
            <h1 id="orders-heading" className="font-headline text-headline-sm lg:text-headline-lg text-on-surface">
              Order Langganan
            </h1>
            <p className="font-body text-body-sm lg:text-body-lg text-on-surface-variant mt-0.5 lg:mt-1 max-w-prose">
              Kelola permintaan langganan dari halaman utama, verifikasi pembayaran, lalu aktifkan portal masjid.
              Perpanjangan manual juga dapat dilakukan dari menu Kelola Masjid.
            </p>
          </div>
          <a href="/" className="hidden lg:inline-flex btn-secondary px-4 shrink-0">
            <Icon name="open_in_new" className="text-[18px]" />
            Buka Halaman Utama
          </a>
        </section>

        {/* Summary */}
        <section aria-label="Ringkasan Order" className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-gutter-lg">
          {[
            { label: 'Total Order', value: counts.total, icon: 'receipt_long', tone: 'text-secondary' },
            { label: 'Order Baru', value: counts.pending, icon: 'fiber_new', tone: 'text-on-tertiary-container' },
            { label: 'Sedang Diproses', value: counts.inProgress, icon: 'hourglass_top', tone: 'text-primary' },
            { label: 'Sudah Aktif', value: counts.activated, icon: 'verified', tone: 'text-success' },
          ].map((card) => (
            <article
              key={card.label}
              className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-2"
            >
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-label text-label-sm lg:text-label-lg text-on-surface-variant">{card.label}</h2>
                <Icon name={card.icon} className={`text-[20px] shrink-0 ${card.tone}`} />
              </header>
              <p className="font-metric text-metric-md lg:text-metric-lg text-on-surface tabular-nums">{card.value}</p>
            </article>
          ))}
        </section>

        {/* Filters */}
        <section aria-label="Filter Order" className="flex flex-col gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              const count =
                f.key === 'all'
                  ? counts.total
                  : f.key === 'closed'
                    ? list.filter((o) => o.status === 'rejected' || o.status === 'cancelled').length
                    : list.filter((o) => o.status === f.key).length;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full font-label text-label-md whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {f.label}
                  <span
                    className={`font-metric text-[11px] tabular-nums ${
                      active ? 'text-on-primary/80' : 'text-on-surface-variant/80'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Icon
              name="search"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nomor order, nama masjid, atau narahubung"
              aria-label="Cari order langganan"
              className="field-input pl-10"
            />
          </div>
        </section>

        {/* Orders */}
        <section aria-labelledby="order-list-heading" className="flex flex-col gap-3">
          <h2 id="order-list-heading" className="hidden lg:block font-headline text-headline-sm text-on-surface">
            Daftar Order
          </h2>

          {list.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 lg:p-12 text-center flex flex-col items-center gap-3">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                <Icon name="inbox" className="text-[24px]" />
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">Belum ada order langganan</h3>
              <p className="font-body text-body-md text-on-surface-variant max-w-md">
                Permintaan langganan yang dikirim dari formulir di halaman utama akan muncul di sini untuk diproses.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-2.5">
              <Icon name="search_off" className="text-[26px] text-on-surface-variant" />
              <h3 className="font-headline text-title-md text-on-surface">Tidak ada order yang cocok</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Ubah filter status atau kata kunci pencarian.
              </p>
              <button
                type="button"
                className="btn-secondary !min-h-[38px] mt-1"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
              >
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
                      {['Order', 'Masjid & Narahubung', 'Paket', 'Status', 'Dibuat', 'Aksi'].map((head, index) => (
                        <th
                          key={head}
                          scope="col"
                          className={`px-5 py-3.5 font-label text-label-md text-on-surface-variant ${
                            index === 2 ? 'text-right' : index === 5 ? 'text-right' : ''
                          }`}
                        >
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filtered.map((order) => (
                      <tr key={order.id} className="hover:bg-surface-container-low transition-colors duration-state-change">
                        <td className="px-5 py-4 align-top">
                          <code className="font-metric text-[12px] text-on-surface">{order.orderNumber}</code>
                          {order.activatedAt && (
                            <p className="font-body text-[11px] text-on-surface-variant mt-1">
                              Aktif {formatDateFromIsoWib(order.activatedAt)}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4 align-top max-w-[300px]">
                          <div className="font-title text-title-sm text-on-surface">{order.mosqueName}</div>
                          <div className="font-body text-body-sm text-on-surface-variant mt-0.5">{order.area}</div>
                          <div className="font-body text-[11px] text-on-surface-variant mt-1 break-words">
                            {order.contactName} · {order.contactPhone}
                            <br />
                            {order.contactEmail}
                          </div>
                        </td>
                        <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                          <div className="font-metric text-title-sm text-on-surface tabular-nums">
                            {formatRupiah(order.amount)}
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant mt-0.5">
                            {order.billingCycleLabel}
                          </div>
                        </td>
                        <td className="px-5 py-4 align-top whitespace-nowrap">
                          <span className={`pill ${orderStatusPillClass(order.status)}`}>
                            {order.statusLabel || STATUS_LABEL[order.status] || order.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 align-top whitespace-nowrap font-body text-body-sm text-on-surface-variant">
                          {formatDateFromIsoWib(order.createdAt)}
                        </td>
                        <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetail(order)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-outline-variant bg-surface-container-lowest text-on-surface rounded hover:bg-surface-container font-label text-label-sm transition-colors"
                            >
                              <Icon name="visibility" className="text-[16px]" />
                              Detail
                            </button>
                            {order.status !== 'activated' &&
                              order.status !== 'rejected' &&
                              order.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => openActivate(order)}
                                  className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 bg-primary text-on-primary rounded hover:bg-secondary font-label text-label-sm transition-colors"
                                >
                                  <Icon name="bolt" className="text-[16px]" />
                                  Aktifkan
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div aria-label="Daftar Order Langganan" className="lg:hidden flex flex-col gap-3">
                {filtered.map((order) => (
                  <article
                    key={order.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <code className="font-metric text-[12px] text-on-surface-variant">{order.orderNumber}</code>
                        <h3 className="font-title text-title-sm text-on-surface mt-0.5">{order.mosqueName}</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">{order.area}</p>
                      </div>
                      <span className={`pill shrink-0 ${orderStatusPillClass(order.status)}`}>
                        {order.statusLabel || STATUS_LABEL[order.status] || order.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-outline-variant">
                      <div>
                        <span className="font-label text-label-sm text-on-surface-variant block">Nominal</span>
                        <span className="font-metric text-title-sm text-on-surface tabular-nums">
                          {formatRupiah(order.amount)}
                        </span>
                        <span className="font-body text-[11px] text-on-surface-variant block">
                          {order.billingCycleLabel}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-label text-label-sm text-on-surface-variant block">Dibuat</span>
                        <span className="font-body text-body-sm text-on-surface">
                          {formatDateFromIsoWib(order.createdAt)}
                        </span>
                      </div>
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant break-words">
                      {order.contactName} · {order.contactPhone}
                      <br />
                      {order.contactEmail}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => openDetail(order)} className="btn-secondary flex-1 !min-h-[40px]">
                        <Icon name="visibility" className="text-[16px]" />
                        Detail
                      </button>
                      {order.status !== 'activated' &&
                        order.status !== 'rejected' &&
                        order.status !== 'cancelled' && (
                          <button type="button" onClick={() => openActivate(order)} className="btn-primary flex-1 !min-h-[40px]">
                            <Icon name="bolt" className="text-[16px]" />
                            Aktifkan
                          </button>
                        )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>

      {/* ================================================================ Detail modal */}
      <Modal open={detail !== null} onClose={closeDetail} labelledBy="order-detail-title" panelClassName="sm:max-w-xl">
        {detail && (
          <form onSubmit={saveDetail} className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">Detail Order Langganan</p>
                <h2 id="order-detail-title" className="font-headline text-title-lg text-on-surface mt-0.5">
                  {detail.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup detail order"
                onClick={closeDetail}
                disabled={savingDetail}
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container transition-colors shrink-0 disabled:opacity-50"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className={`pill ${orderStatusPillClass(detail.status)}`}>
                {detail.statusLabel || STATUS_LABEL[detail.status] || detail.status}
              </span>
              <span className="font-metric text-title-md text-on-surface tabular-nums">{formatRupiah(detail.amount)}</span>
            </div>

            <dl className="rounded-md bg-surface-container-low border border-outline-variant divide-y divide-outline-variant text-body-sm">
              {[
                ['Masjid', detail.mosqueName],
                ['Area', detail.area],
                ['Alamat', detail.address],
                ['Narahubung', detail.contactName],
                ['WhatsApp', detail.contactPhone],
                ['Email', detail.contactEmail],
                ['Paket', `${detail.planName} · ${detail.billingCycleLabel}`],
                ['Dibuat', formatDateFromIsoWib(detail.createdAt)],
                ...(detail.paidAt ? [['Dibayar', formatDateFromIsoWib(detail.paidAt)]] : []),
                ...(detail.activatedAt ? [['Diaktifkan', formatDateFromIsoWib(detail.activatedAt)]] : []),
                ...(detail.activatedMosqueName
                  ? [['Masjid terhubung', `${detail.activatedMosqueName} (${detail.activatedMosqueSlug})`]]
                  : []),
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="font-label text-label-sm text-on-surface-variant shrink-0">{label}</dt>
                  <dd className="font-body text-body-sm text-on-surface text-right break-words">{value}</dd>
                </div>
              ))}
            </dl>

            {detail.notes && (
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-3">
                <p className="font-label text-label-sm text-on-surface-variant">Catatan pemohon</p>
                <p className="font-body text-body-sm text-on-surface mt-0.5 whitespace-pre-line">{detail.notes}</p>
              </div>
            )}

            {detail.activatedMosqueSlug && (
              <a
                href={portalHref(detail.activatedMosqueSlug)}
                className="btn-secondary !min-h-[40px] w-full"
              >
                <Icon name="open_in_new" className="text-[17px]" />
                Lihat Portal Masjid
              </a>
            )}

            {detailError && (
              <div
                role="alert"
                className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
              >
                <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                <span>{detailError}</span>
              </div>
            )}

            {detail.status !== 'activated' ? (
              <div>
                <label htmlFor="order-status" className="field-label">
                  Status Order
                </label>
                <select
                  id="order-status"
                  value={detailStatus}
                  onChange={(e) => setDetailStatus(e.target.value)}
                  disabled={savingDetail}
                  className="field-input"
                >
                  {['pending', 'contacted', 'paid', 'rejected', 'cancelled'].map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>
                <p className="font-body text-[11px] text-on-surface-variant mt-1">
                  Gunakan tombol <strong>Aktifkan</strong> setelah pembayaran terverifikasi untuk mengaktifkan langganan.
                </p>
              </div>
            ) : (
              <div className="rounded-md bg-success-container text-on-success-container border border-success/20 p-3 font-body text-body-sm">
                Order ini sudah diaktifkan. Status tidak dapat diubah lagi; catatan admin masih dapat diperbarui.
              </div>
            )}

            <div>
              <label htmlFor="order-admin-notes" className="field-label">
                Catatan Admin <span className="font-normal">(internal)</span>
              </label>
              <textarea
                id="order-admin-notes"
                rows={2}
                maxLength={1000}
                placeholder="Contoh: pembayaran diverifikasi 19 Des 2026, bukti transfer tersimpan."
                value={detailNotes}
                onChange={(e) => setDetailNotes(e.target.value)}
                disabled={savingDetail}
                className="field-input resize-none"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" onClick={closeDetail} disabled={savingDetail} className="btn-secondary sm:min-w-[110px]">
                Batal
              </button>
              <button type="submit" disabled={savingDetail} className="btn-primary sm:min-w-[150px]">
                {savingDetail ? (
                  <>
                    <Spinner />
                    Menyimpan…
                  </>
                ) : (
                  <>
                    <Icon name="save" className="text-[18px]" />
                    Simpan Perubahan
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ================================================================ Activate modal */}
      <Modal
        open={activateTarget !== null}
        onClose={closeActivate}
        labelledBy="activate-order-title"
        panelClassName="sm:max-w-lg"
      >
        {activateTarget && (
          <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">Aktivasi Langganan</p>
                <h2 id="activate-order-title" className="font-headline text-title-lg text-on-surface mt-0.5">
                  {activateTarget.orderNumber}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {activateTarget.mosqueName} · {activateTarget.billingCycleLabel} ·{' '}
                  {formatRupiah(activateTarget.amount)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup aktivasi"
                onClick={closeActivate}
                disabled={activating}
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container transition-colors shrink-0 disabled:opacity-50"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="rounded-md bg-primary-container text-on-primary-container p-3 font-body text-body-sm flex items-start gap-2">
              <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
              <span>
                Aktivasi akan menambahkan masa langganan <strong>{activateTarget.billingCycleLabel.toLowerCase()}</strong>{' '}
                untuk masjid yang dipilih. Portal publik masjid tetap sama; hanya masa aktif panel pengurus yang
                diperpanjang.
              </span>
            </div>

            {activateError && (
              <div
                role="alert"
                className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
              >
                <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                <span>{activateError}</span>
              </div>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="field-label">Pilih Masjid</legend>
              <label
                className={`flex items-start gap-2.5 rounded-md border p-3 cursor-pointer transition-colors ${
                  activateMode === 'create'
                    ? 'border-secondary bg-primary-container'
                    : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                }`}
              >
                <input
                  type="radio"
                  name="activate-mode"
                  value="create"
                  checked={activateMode === 'create'}
                  onChange={() => setActivateMode('create')}
                  disabled={activating}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-label text-label-lg text-on-surface block">Buat masjid baru dari data order</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Subdomain dan profil masjid dibuat otomatis dari formulir langganan.
                  </span>
                </span>
              </label>
              <label
                className={`flex items-start gap-2.5 rounded-md border p-3 cursor-pointer transition-colors ${
                  activateMode === 'existing'
                    ? 'border-secondary bg-primary-container'
                    : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                }`}
              >
                <input
                  type="radio"
                  name="activate-mode"
                  value="existing"
                  checked={activateMode === 'existing'}
                  onChange={() => setActivateMode('existing')}
                  disabled={activating}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-label text-label-lg text-on-surface block">Gunakan masjid yang sudah terdaftar</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Cocok untuk perpanjangan atau masjid yang sudah tampil di portal.
                  </span>
                </span>
              </label>
            </fieldset>

            {activateMode === 'create' ? (
              <div>
                <label htmlFor="activate-opening" className="field-label">
                  Saldo Awal Kas (Rp) <span className="font-normal">(opsional)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-label text-body-md text-on-surface-variant pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="activate-opening"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={groupDigits(openingDigits)}
                    onChange={(e) => setOpeningDigits(digitsOnly(e.target.value).slice(0, 12))}
                    disabled={activating}
                    className="field-input pl-9 tabular-nums"
                  />
                </div>
                <p className="font-body text-[11px] text-on-surface-variant mt-1">
                  Saldo awal dicatat pada periode laporan pertama masjid.
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="activate-mosque" className="field-label">
                  Masjid Terdaftar
                </label>
                <select
                  id="activate-mosque"
                  value={existingMosqueId}
                  onChange={(e) => setExistingMosqueId(e.target.value ? Number(e.target.value) : '')}
                  disabled={activating}
                  className="field-input"
                >
                  <option value="">Pilih masjid…</option>
                  {activeExisting.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.slug}) — {subscriptionStateLabel(m.subscription)}
                    </option>
                  ))}
                </select>
                {activeExisting.length === 0 && (
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    Belum ada masjid non-demo yang terdaftar. Gunakan opsi buat masjid baru.
                  </p>
                )}
                {existingMosqueId !== '' && (
                  <p className="font-body text-[11px] text-on-surface-variant mt-1">
                    Status saat ini:{' '}
                    {subscriptionStateLabel(
                      activeExisting.find((m) => m.id === existingMosqueId)?.subscription,
                    )}
                    {activeExisting.find((m) => m.id === existingMosqueId)?.subscription.subscriptionEndsAt
                      ? ` · aktif sampai ${formatSubscriptionDate(
                          activeExisting.find((m) => m.id === existingMosqueId)?.subscription.subscriptionEndsAt,
                        )}`
                      : ''}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" onClick={closeActivate} disabled={activating} className="btn-secondary sm:min-w-[110px]">
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmActivate()}
                disabled={activating || (activateMode === 'existing' && existingMosqueId === '')}
                className="btn-primary sm:min-w-[170px]"
              >
                {activating ? (
                  <>
                    <Spinner />
                    Mengaktifkan…
                  </>
                ) : (
                  <>
                    <Icon name="bolt" className="text-[18px]" />
                    Aktifkan Langganan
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
