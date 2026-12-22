import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import type {
  AdminMosque,
  BillingCycle,
  CreateMosquePayload,
  ExtendSubscriptionResponse,
  UpdateMosquePayload,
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
import { useMosque } from '../context/MosqueContext';
import { useToast } from '../context/ToastContext';
import {
  digitsOnly,
  formatDateFromIsoWib,
  formatMonthLong,
  formatRupiah,
  groupDigits,
} from '../lib/format';
import { detectTenant, tenantPortalLabel, tenantSiteUrl } from '../lib/tenant';

interface MosqueFormState {
  name: string;
  area: string;
  address: string;
  phone: string;
  email: string;
  officeHours: string;
  openingDigits: string;
  description: string;
}

const EMPTY_FORM: MosqueFormState = {
  name: '',
  area: '',
  address: '',
  phone: '',
  email: '',
  officeHours: '',
  openingDigits: '',
  description: '',
};

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

export function AdminMosquesPage() {
  const { token, logout } = useAuth();
  const { setActiveSlug, reload: reloadPublicMosques, tenantMode } = useMosque();
  const navigate = useNavigate();
  const toast = useToast();
  const tenant = detectTenant();
  const portalAddress = (slug: string) => tenantPortalLabel(tenant, slug);

  const [mosques, setMosques] = useState<AdminMosque[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMosque, setEditingMosque] = useState<AdminMosque | null>(null);
  const [form, setForm] = useState<MosqueFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminMosque | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [extendTarget, setExtendTarget] = useState<AdminMosque | null>(null);
  const [extendCycle, setExtendCycle] = useState<BillingCycle>('monthly');
  const [extending, setExtending] = useState(false);
  const [extendError, setExtendError] = useState<string | null>(null);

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
        const res = await api.get<AdminMosque[]>('/admin/mosques', token);
        setMosques(res);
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

  const openModal = () => {
    setEditingMosque(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (mosque: AdminMosque) => {
    setEditingMosque(mosque);
    setForm({
      name: mosque.name,
      area: mosque.area,
      address: mosque.address,
      phone: mosque.phone ?? '',
      email: mosque.email ?? '',
      officeHours: mosque.officeHours ?? '',
      openingDigits: '',
      description: mosque.description ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingMosque(null);
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || saving) return;
    setFormError(null);

    const name = form.name.trim();
    const area = form.area.trim();
    const address = form.address.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    const officeHours = form.officeHours.trim();
    const description = form.description.trim();

    if (name.length < 3) {
      setFormError('Nama masjid minimal 3 karakter.');
      return;
    }
    if (name.length > 160) {
      setFormError('Nama masjid maksimal 160 karakter.');
      return;
    }
    if (area.length < 2) {
      setFormError('Area atau kecamatan wajib diisi.');
      return;
    }
    if (address.length < 5) {
      setFormError('Alamat lengkap wajib diisi (minimal 5 karakter).');
      return;
    }
    if (email && !EMAIL_PATTERN.test(email)) {
      setFormError('Format email masjid tidak valid.');
      return;
    }
    if (!editingMosque) {
      if (form.openingDigits.length > 12) {
        setFormError('Saldo awal terlalu besar.');
        return;
      }
      const openingBalance = form.openingDigits ? Number(form.openingDigits) : 0;
      if (!Number.isFinite(openingBalance) || openingBalance < 0) {
        setFormError('Saldo awal tidak boleh negatif.');
        return;
      }
    }

    setSaving(true);
    try {
      if (editingMosque) {
        const payload: UpdateMosquePayload = {
          name,
          area,
          address,
          phone: phone || null,
          email: email || null,
          officeHours: officeHours || null,
          description: description || null,
        };
        const updated = await api.put<AdminMosque>(`/admin/mosques/${editingMosque.id}`, payload, token);
        setMosques((prev) => (prev ?? []).map((m) => (m.id === updated.id ? updated : m)));
        setModalOpen(false);
        setEditingMosque(null);
        setForm(EMPTY_FORM);
        reloadPublicMosques();
        toast(`"${updated.name}" berhasil diperbarui di portal publik.`, 'success');
      } else {
        const openingBalance = form.openingDigits ? Number(form.openingDigits) : 0;
        const payload: CreateMosquePayload = {
          name,
          area,
          address,
          phone: phone || null,
          email: email || null,
          officeHours: officeHours || null,
          description: description || null,
          openingBalance,
        };
        const created = await api.post<AdminMosque>('/admin/mosques', payload, token);
        setMosques((prev) => [...(prev ?? []), created]);
        setModalOpen(false);
        setForm(EMPTY_FORM);
        reloadPublicMosques();
        toast(`"${created.name}" berhasil ditambahkan ke portal publik.`, 'success');
      }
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

  const openPortal = (mosque: AdminMosque) => {
    // Production: each mosque lives on its own subdomain (same wildcard DNS/TLS).
    if (tenantMode === 'central') {
      window.open(tenantSiteUrl(tenant, mosque.slug), '_blank', 'noopener,noreferrer');
      return;
    }
    // Local development: switch the in-app mosque selector.
    setActiveSlug(mosque.slug);
    reloadPublicMosques();
    navigate('/');
  };

  // ---------------------------------------------------------------- delete
  const openDeleteModal = (mosque: AdminMosque) => {
    setDeleteError(null);
    setDeleteTarget(mosque);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleDelete = async () => {
    if (!token || !deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.del<void>(`/admin/mosques/${deleteTarget.id}`, token);
      const removed = deleteTarget;
      setMosques((prev) => (prev ?? []).filter((m) => m.id !== removed.id));
      setDeleteTarget(null);
      reloadPublicMosques();
      toast(`"${removed.name}" beserta transaksi dan akunnya telah dihapus dari portal publik.`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  // ---------------------------------------------------------------- extend subscription
  const openExtendModal = (mosque: AdminMosque) => {
    setExtendError(null);
    setExtendCycle('monthly');
    setExtendTarget(mosque);
  };

  const closeExtendModal = () => {
    if (extending) return;
    setExtendTarget(null);
    setExtendError(null);
  };

  const handleExtend = async () => {
    if (!token || !extendTarget || extending) return;
    setExtending(true);
    setExtendError(null);
    try {
      const res = await api.post<ExtendSubscriptionResponse>(
        `/admin/mosques/${extendTarget.id}/subscription/extend`,
        { billingCycle: extendCycle },
        token,
      );
      setMosques((prev) =>
        (prev ?? []).map((m) => (m.id === res.mosqueId ? { ...m, subscription: res.subscription } : m)),
      );
      setExtendTarget(null);
      toast(
        `Langganan ${res.mosqueName} diperpanjang (${subscriptionStateLabel(res.subscription)}).`,
        'success',
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setExtendError(errorMessage(err));
    } finally {
      setExtending(false);
    }
  };

  // ---------------------------------------------------------------- loading / error
  if (loading && !mosques) {
    return (
      <AdminShell active="masjid" subtitle="Administrasi Sistem">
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

  if (error && !mosques) {
    return (
      <AdminShell active="masjid" subtitle="Administrasi Sistem">
        <main className="flex-1 flex items-center justify-center px-gutter-md py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat daftar masjid</h1>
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

  const list = mosques ?? [];
  const totalUsers = list.reduce((sum, m) => sum + m.userCount, 0);
  const totalPublished = list.reduce((sum, m) => sum + m.publishedTransactionCount, 0);

  return (
    <AdminShell active="masjid" subtitle="Administrasi Sistem">
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-xl">
        {/* Page heading */}
        <section
          aria-labelledby="mosques-heading"
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-gutter-md lg:gap-gutter-lg"
        >
          <div>
            <div className="hidden lg:flex items-center gap-2 mb-2">
              <span className="pill bg-tertiary-container text-on-tertiary-container">
                <Icon name="admin_panel_settings" className="text-[14px]" />
                Admin Sistem
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {list.length} masjid terdaftar di portal
              </span>
            </div>
            <h1 id="mosques-heading" className="font-headline text-headline-sm lg:text-headline-lg text-on-surface">
              Kelola Masjid
            </h1>
            <p className="font-body text-body-sm lg:text-body-lg text-on-surface-variant mt-0.5 lg:mt-1 max-w-prose">
              Tambahkan masjid baru, perbarui profil masjid, atau hapus masjid yang tidak lagi dikelola. Perubahan
              langsung tercermin di portal transparansi publik.
            </p>
          </div>

          <button type="button" onClick={openModal} className="hidden lg:inline-flex btn-primary px-5 shrink-0">
            <Icon name="add" className="text-[18px]" />
            Tambah Masjid
          </button>
        </section>

        {/* Mobile summary row */}
        <div className="lg:hidden grid grid-cols-2 gap-3">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Masjid Terdaftar</span>
            <p className="font-metric text-metric-md text-on-surface tabular-nums mt-1">{list.length}</p>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Akun Pengurus</span>
            <p className="font-metric text-metric-md text-on-surface tabular-nums mt-1">{totalUsers}</p>
          </div>
        </div>

        {/* Mobile add button */}
        <button type="button" onClick={openModal} className="lg:hidden btn-primary w-full">
          <Icon name="add" className="text-[18px]" />
          Tambah Masjid
        </button>

        {/* Desktop summary cards */}
        <section aria-label="Ringkasan Data Masjid" className="hidden lg:grid grid-cols-3 gap-gutter-lg items-stretch">
          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Masjid Terdaftar</h2>
              <Icon name="mosque" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{list.length}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Tampil di portal publik jamaah</p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Akun Pengurus</h2>
              <Icon name="group" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{totalUsers}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Bendahara, ketua, dan admin sistem</p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Transaksi Terpublikasi</h2>
              <Icon name="receipt_long" className="text-[20px] text-success shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{totalPublished}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Akumulasi seluruh masjid</p>
            </div>
          </article>
        </section>

        {/* Mosque list */}
        <section aria-labelledby="mosque-list-heading" className="flex flex-col gap-3">
          <h2 id="mosque-list-heading" className="hidden lg:block font-headline text-headline-sm text-on-surface">
            Daftar Masjid
          </h2>

          {/* Desktop table */}
          <div className="hidden lg:block w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant rounded-md">
            {list.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="mosque" className="text-[24px]" />
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">Belum ada masjid terdaftar</h3>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  Gunakan tombol &ldquo;Tambah Masjid&rdquo; untuk mendaftarkan masjid pertama ke portal.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Masjid
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Alamat &amp; Kontak
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Pengurus
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Transaksi
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Saldo Kas
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {list.map((m) => (
                    <tr key={m.id} className="hover:bg-surface-container-low transition-colors duration-state-change">
                      <td className="px-5 py-4 align-top">
                        <div className="font-title text-title-sm text-on-surface">{m.name}</div>
                        <div className="font-body text-body-sm text-on-surface-variant mt-0.5">{m.area}</div>
                        <code className="inline-block mt-1.5 px-1.5 py-0.5 rounded bg-surface-container font-body text-[11px] text-on-surface-variant">
                          {portalAddress(m.slug)}
                        </code>
                        <div className="mt-1.5">
                          <span className={`pill ${subscriptionStatePillClass(m.subscription.state)}`}>
                            <Icon
                              name={m.subscription.isDemo ? 'visibility' : 'workspace_premium'}
                              className="text-[12px]"
                            />
                            {subscriptionStateLabel(m.subscription)}
                          </span>
                        </div>
                        {!m.subscription.isDemo && m.subscription.subscriptionEndsAt && (
                          <div className="font-body text-[11px] text-on-surface-variant mt-1">
                            s.d. {formatSubscriptionDate(m.subscription.subscriptionEndsAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top max-w-[260px]">
                        <div className="font-body text-body-md text-on-surface">{m.address}</div>
                        {(m.phone || m.email) && (
                          <div className="font-body text-body-sm text-on-surface-variant mt-1 break-words">
                            {[m.phone, m.email].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <span className="font-metric text-title-sm text-on-surface tabular-nums">{m.userCount}</span>
                        <span className="font-body text-body-sm text-on-surface-variant"> akun</span>
                      </td>
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <div className="font-body text-body-md text-on-surface">
                          <span className="font-metric tabular-nums">{m.publishedTransactionCount}</span> terpublikasi
                        </div>
                        {m.pendingTransactionCount > 0 ? (
                          <span className="pill bg-tertiary-container text-on-tertiary-container mt-1.5">
                            {m.pendingTransactionCount} menunggu
                          </span>
                        ) : (
                          <div className="font-body text-body-sm text-on-surface-variant mt-0.5">Tidak ada antrean</div>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                        <div className="font-metric text-title-sm text-on-surface tabular-nums">
                          {formatRupiah(m.closingBalance)}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {m.latestPeriodKey ? `Periode ${formatMonthLong(m.latestPeriodKey)}` : 'Belum ada periode'}
                        </div>
                        {m.lastPublishedAt && (
                          <div className="font-body text-[11px] text-on-surface-variant mt-0.5">
                            Publikasi terakhir {formatDateFromIsoWib(m.lastPublishedAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPortal(m)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-outline-variant bg-surface-container-lowest text-on-surface rounded hover:bg-surface-container font-label text-label-sm transition-colors"
                          >
                            Lihat Portal
                            <Icon name="open_in_new" className="text-[16px]" />
                          </button>
                          {!m.subscription.isDemo && (
                            <button
                              type="button"
                              onClick={() => openExtendModal(m)}
                              aria-label={`Perpanjang langganan ${m.name}`}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-secondary/40 bg-primary-container text-on-primary-container rounded hover:bg-primary-container/70 font-label text-label-sm transition-colors"
                            >
                              <Icon name="autorenew" className="text-[16px]" />
                              Perpanjang
                            </button>
                          )}
                          {!m.subscription.isDemo && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(m)}
                                aria-label={`Edit masjid ${m.name}`}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-outline-variant bg-surface-container-lowest text-on-surface rounded hover:bg-surface-container font-label text-label-sm transition-colors"
                              >
                                <Icon name="edit" className="text-[16px]" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => openDeleteModal(m)}
                                aria-label={`Hapus masjid ${m.name}`}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-danger/30 bg-surface-container-lowest text-on-danger-container rounded hover:bg-danger-container font-label text-label-sm transition-colors"
                              >
                                <Icon name="delete" className="text-[16px]" />
                                Hapus
                              </button>
                            </div>
                          )}
                          {m.subscription.isDemo && (
                            <span className="font-body text-[11px] text-on-surface-variant">Tenant demo dilindungi</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile cards */}
          <div aria-label="Daftar Masjid" className="lg:hidden flex flex-col gap-3">
            {list.length === 0 && (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 text-center flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="mosque" className="text-[22px]" />
                </span>
                <h3 className="font-headline text-title-md text-on-surface">Belum ada masjid terdaftar</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Tambahkan masjid untuk menampilkannya di portal publik.
                </p>
              </div>
            )}
            {list.map((m) => (
              <article
                key={m.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-title text-title-sm text-on-surface">{m.name}</h3>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">{m.area}</p>
                    <code className="inline-block mt-1 px-1.5 py-0.5 rounded bg-surface-container font-body text-[11px] text-on-surface-variant">
                      {portalAddress(m.slug)}
                    </code>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="pill bg-tertiary-container text-on-tertiary-container">
                      {m.userCount} pengurus
                    </span>
                    <span className={`pill ${subscriptionStatePillClass(m.subscription.state)}`}>
                      {subscriptionStateLabel(m.subscription)}
                    </span>
                  </div>
                </div>
                <div className="font-body text-body-sm text-on-surface-variant flex items-start gap-1.5">
                  <Icon name="location_on" className="text-[16px] shrink-0 mt-0.5" />
                  <span>{m.address}</span>
                </div>
                {!m.subscription.isDemo && m.subscription.subscriptionEndsAt && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Langganan aktif sampai {formatSubscriptionDate(m.subscription.subscriptionEndsAt)}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-outline-variant">
                  <div>
                    <span className="font-label text-label-sm text-on-surface-variant block">Transaksi</span>
                    <span className="font-body text-body-md text-on-surface">
                      {m.publishedTransactionCount} terpublikasi
                      {m.pendingTransactionCount > 0 ? ` · ${m.pendingTransactionCount} menunggu` : ''}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-label text-label-sm text-on-surface-variant block">Saldo Kas</span>
                    <span className="font-metric text-title-sm text-on-surface tabular-nums">
                      {formatRupiah(m.closingBalance)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => openPortal(m)}
                    className="btn-secondary w-full !min-h-[40px]"
                  >
                    Lihat Portal
                    <Icon name="open_in_new" className="text-[16px]" />
                  </button>
                  {!m.subscription.isDemo && (
                    <button
                      type="button"
                      onClick={() => openExtendModal(m)}
                      className="btn-primary w-full !min-h-[40px]"
                    >
                      <Icon name="autorenew" className="text-[16px]" />
                      Perpanjang Langganan
                    </button>
                  )}
                  {!m.subscription.isDemo ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        aria-label={`Edit masjid ${m.name}`}
                        className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
                      >
                        <Icon name="edit" className="text-[16px]" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteModal(m)}
                        aria-label={`Hapus masjid ${m.name}`}
                        className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 py-2 rounded border border-danger/30 bg-surface-container-lowest text-on-danger-container hover:bg-danger-container font-label text-label-md transition-colors"
                      >
                        <Icon name="delete" className="text-[16px]" />
                        Hapus
                      </button>
                    </div>
                  ) : (
                    <p className="font-body text-[11px] text-on-surface-variant text-center">
                      Tenant demo publik dilindungi dan tidak dapat diubah dari panel.
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* ================================================================ Add / edit mosque modal */}
      <Modal open={modalOpen} onClose={closeModal} labelledBy="mosque-form-title" panelClassName="sm:max-w-lg">
        <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-3">
            <div>
              <h2 id="mosque-form-title" className="font-headline text-title-lg text-on-surface">
                {editingMosque ? 'Edit Masjid' : 'Tambah Masjid Baru'}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {editingMosque
                  ? `Perbarui profil masjid yang tampil di portal publik. Alamat publik ${portalAddress(editingMosque.slug)} tidak berubah.`
                  : 'Masjid akan langsung tampil di portal publik dengan alamat subdomain otomatis.'}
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

          <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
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
              <label htmlFor="mosque-name" className="font-label text-label-md text-on-surface block mb-1">
                Nama Masjid
              </label>
              <input
                id="mosque-name"
                type="text"
                required
                maxLength={160}
                autoFocus
                placeholder="Contoh: Masjid Al-Amanah"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                disabled={saving}
                className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="mosque-area" className="font-label text-label-md text-on-surface block mb-1">
                Area / Kecamatan
              </label>
              <input
                id="mosque-area"
                type="text"
                required
                maxLength={160}
                placeholder="Contoh: Cilandak, Jakarta Selatan"
                value={form.area}
                onChange={(e) => setForm((prev) => ({ ...prev, area: e.target.value }))}
                disabled={saving}
                className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="mosque-address" className="font-label text-label-md text-on-surface block mb-1">
                Alamat Lengkap
              </label>
              <textarea
                id="mosque-address"
                required
                rows={2}
                maxLength={300}
                placeholder="Nama jalan, nomor, kelurahan, kota"
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                disabled={saving}
                className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60 resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mosque-phone" className="font-label text-label-md text-on-surface block mb-1">
                  Nomor Telepon <span className="text-on-surface-variant font-normal">(opsional)</span>
                </label>
                <input
                  id="mosque-phone"
                  type="tel"
                  maxLength={60}
                  placeholder="021-1234567"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  disabled={saving}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="mosque-email" className="font-label text-label-md text-on-surface block mb-1">
                  Email Masjid <span className="text-on-surface-variant font-normal">(opsional)</span>
                </label>
                <input
                  id="mosque-email"
                  type="email"
                  inputMode="email"
                  maxLength={160}
                  placeholder="sekretariat@masjid.id"
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  disabled={saving}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div className={`grid gap-3 ${editingMosque ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              <div>
                <label htmlFor="mosque-hours" className="font-label text-label-md text-on-surface block mb-1">
                  Jam Operasional <span className="text-on-surface-variant font-normal">(opsional)</span>
                </label>
                <input
                  id="mosque-hours"
                  type="text"
                  maxLength={120}
                  placeholder="Setiap hari, 05.00–21.00 WIB"
                  value={form.officeHours}
                  onChange={(e) => setForm((prev) => ({ ...prev, officeHours: e.target.value }))}
                  disabled={saving}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                />
              </div>
              {!editingMosque && (
                <div>
                  <label htmlFor="mosque-opening" className="font-label text-label-md text-on-surface block mb-1">
                    Saldo Awal Kas (Rp) <span className="text-on-surface-variant font-normal">(opsional)</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-label text-body-md text-on-surface-variant pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="mosque-opening"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      value={groupDigits(form.openingDigits)}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, openingDigits: digitsOnly(e.target.value).slice(0, 12) }))
                      }
                      disabled={saving}
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface tabular-nums placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="mosque-desc" className="font-label text-label-md text-on-surface block mb-1">
                Deskripsi Singkat <span className="text-on-surface-variant font-normal">(opsional)</span>
              </label>
              <textarea
                id="mosque-desc"
                rows={2}
                maxLength={1500}
                placeholder="Profil singkat masjid yang tampil di halaman Tentang Masjid"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                disabled={saving}
                className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60 resize-none"
              />
              <p className="font-body text-[11px] text-on-surface-variant mt-1">
                Jika dikosongkan, AMANIRA akan memakai deskripsi bawaan.
              </p>
            </div>

            <div className="flex items-start gap-2 rounded bg-primary-container text-on-primary-container p-3">
              <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
              <p className="font-body text-body-sm">
                {editingMosque ? (
                  <>
                    Perubahan profil langsung tampil di portal publik. Saldo awal kas dan riwayat laporan keuangan
                    masjid tidak berubah dari formulir ini.
                  </>
                ) : (
                  <>
                    Setelah masjid ditambahkan, buat akun pengurus melalui menu <strong>Kelola Pengguna</strong> agar
                    bendahara dapat mulai mencatat transaksi.
                  </>
                )}
              </p>
            </div>

            <button type="submit" className="mt-1 w-full btn-primary px-4" disabled={saving}>
              {saving ? (
                <>
                  <Spinner />
                  Menyimpan…
                </>
              ) : editingMosque ? (
                'Simpan Perubahan'
              ) : (
                'Simpan & Tambahkan Masjid'
              )}
            </button>
          </form>
        </div>
      </Modal>

      {/* ================================================================ Extend subscription modal */}
      <Modal
        open={extendTarget !== null}
        onClose={closeExtendModal}
        labelledBy="extend-mosque-title"
        panelClassName="sm:max-w-md"
      >
        {extendTarget && (
          <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-variant">Perpanjang Langganan</p>
                <h2 id="extend-mosque-title" className="font-headline text-title-lg text-on-surface mt-0.5 break-words">
                  {extendTarget.name}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Status saat ini: {subscriptionStateLabel(extendTarget.subscription)}
                  {extendTarget.subscription.isLocked ? ' — panel pengurus terkunci' : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup perpanjangan"
                onClick={closeExtendModal}
                disabled={extending}
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container transition-colors shrink-0 disabled:opacity-50"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="rounded-md bg-primary-container text-on-primary-container p-3 font-body text-body-sm flex items-start gap-2">
              <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
              <span>
                Masa aktif baru dihitung dari tanggal berakhir langganan saat ini (atau sejak hari ini bila sudah
                berakhir). Uji coba gratis yang belum terpakai tidak ditambahkan ke masa berbayar.
              </span>
            </div>

            {extendError && (
              <div
                role="alert"
                className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
              >
                <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                <span>{extendError}</span>
              </div>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="field-label">Pilih Siklus Perpanjangan</legend>
              <label
                className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer transition-colors ${
                  extendCycle === 'monthly'
                    ? 'border-secondary bg-primary-container'
                    : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="extend-cycle"
                    value="monthly"
                    checked={extendCycle === 'monthly'}
                    onChange={() => setExtendCycle('monthly')}
                    disabled={extending}
                  />
                  <span>
                    <span className="font-label text-label-lg text-on-surface block">Bulanan</span>
                    <span className="font-body text-body-sm text-on-surface-variant">Tambah 1 bulan</span>
                  </span>
                </span>
                <span className="font-metric text-title-sm text-on-surface tabular-nums">Rp50.000</span>
              </label>
              <label
                className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer transition-colors ${
                  extendCycle === 'yearly'
                    ? 'border-secondary bg-primary-container'
                    : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="extend-cycle"
                    value="yearly"
                    checked={extendCycle === 'yearly'}
                    onChange={() => setExtendCycle('yearly')}
                    disabled={extending}
                  />
                  <span>
                    <span className="font-label text-label-lg text-on-surface block">Tahunan</span>
                    <span className="font-body text-body-sm text-on-surface-variant">Tambah 1 tahun</span>
                  </span>
                </span>
                <span className="font-metric text-title-sm text-on-surface tabular-nums">Rp500.000</span>
              </label>
            </fieldset>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" onClick={closeExtendModal} disabled={extending} className="btn-secondary sm:min-w-[110px]">
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleExtend()}
                disabled={extending}
                className="btn-primary sm:min-w-[170px]"
              >
                {extending ? (
                  <>
                    <Spinner />
                    Memperpanjang…
                  </>
                ) : (
                  <>
                    <Icon name="autorenew" className="text-[18px]" />
                    Perpanjang Sekarang
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ================================================================ Delete mosque modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={closeDeleteModal}
        labelledBy="delete-mosque-title"
        panelClassName="sm:max-w-md"
      >
        {deleteTarget && (
          <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-danger-container text-on-danger-container shrink-0">
                  <Icon name="delete_forever" className="text-[22px]" />
                </span>
                <div className="min-w-0">
                  <h2 id="delete-mosque-title" className="font-headline text-title-lg text-on-surface">
                    Hapus Masjid?
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5 break-words">
                    {deleteTarget.name} · {deleteTarget.area}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup konfirmasi"
                onClick={closeDeleteModal}
                disabled={deleting}
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container transition-colors shrink-0 disabled:opacity-50"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            <div className="rounded-md bg-danger-container border border-danger/20 p-3.5 font-body text-body-sm text-on-danger-container">
              Masjid ini akan dihapus permanen dari portal publik. Seluruh <strong>transaksi</strong>,{' '}
              <strong>periode laporan</strong>, dan <strong>akun pengurus</strong> yang terhubung ke masjid ini juga
              ikut terhapus dan tidak dapat dikembalikan.
            </div>

            {deleteError && (
              <div
                role="alert"
                className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
              >
                <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" onClick={closeDeleteModal} disabled={deleting} className="btn-secondary sm:min-w-[110px]">
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded bg-danger text-on-primary font-label text-label-lg transition-all hover:bg-danger/90 disabled:opacity-50 disabled:pointer-events-none"
              >
                {deleting ? (
                  <>
                    <span
                      className="inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin"
                      aria-hidden="true"
                    />
                    Menghapus…
                  </>
                ) : (
                  <>
                    <Icon name="delete" className="text-[18px]" />
                    Hapus Permanen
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
