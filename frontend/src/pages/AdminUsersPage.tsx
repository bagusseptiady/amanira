import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import {
  ADMIN_ROLES,
  BENDAHARA_ROLE,
  KETUA_ROLE,
  SYSTEM_ADMIN_ROLE,
  type AdminManagedUser,
  type AdminMosque,
  type CreateUserPayload,
  type UpdateUserPayload,
} from '../api/types';
import { AdminShell } from '../components/AdminShell';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateFromIsoWib } from '../lib/format';

interface UserFormState {
  name: string;
  email: string;
  password: string;
  role: string;
  mosqueId: number | null;
}

const EMPTY_FORM: UserFormState = {
  name: '',
  email: '',
  password: '',
  role: 'Bendahara DKM',
  mosqueId: null,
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

function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function RolePill({ role }: { role: string }) {
  const style =
    role === SYSTEM_ADMIN_ROLE
      ? 'bg-tertiary-container text-on-tertiary-container'
      : role === KETUA_ROLE
        ? 'bg-primary-container text-on-primary-container'
        : 'bg-success-container text-on-success-container';
  return <span className={`pill ${style}`}>{role}</span>;
}

export function AdminUsersPage() {
  const { token, logout, user: currentUser, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [users, setUsers] = useState<AdminManagedUser[] | null>(null);
  const [mosques, setMosques] = useState<AdminMosque[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminManagedUser | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminManagedUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
        const [userRes, mosqueRes] = await Promise.all([
          api.get<AdminManagedUser[]>('/admin/users', token),
          api.get<AdminMosque[]>('/admin/mosques', token),
        ]);
        setUsers(userRes);
        setMosques(mosqueRes);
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
    setEditingUser(null);
    setForm({ ...EMPTY_FORM, mosqueId: mosques[0]?.id ?? null });
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: AdminManagedUser) => {
    setEditingUser(u);
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      mosqueId: u.mosqueId,
    });
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingUser(null);
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || saving) return;
    setFormError(null);

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    const password = form.password;
    const editingSelf = editingUser !== null && currentUser?.id === editingUser.id;

    if (name.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      setFormError('Format email tidak valid.');
      return;
    }
    if (editingUser) {
      if (password.length > 0 && password.length < 8) {
        setFormError('Kata sandi minimal 8 karakter.');
        return;
      }
    } else if (password.length < 8) {
      setFormError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (!ADMIN_ROLES.includes(form.role as (typeof ADMIN_ROLES)[number])) {
      setFormError('Pilih peran yang tersedia.');
      return;
    }
    if (form.mosqueId == null) {
      setFormError('Pilih masjid untuk akun ini.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const payload: UpdateUserPayload = {
          name,
          email,
          password: password.length > 0 ? password : null,
          role: editingSelf ? editingUser.role : form.role,
          mosqueId: form.mosqueId,
        };
        const updated = await api.put<AdminManagedUser>(`/admin/users/${editingUser.id}`, payload, token);
        setUsers((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
        if (editingSelf) {
          updateUser({
            id: updated.id,
            name: updated.name,
            email: updated.email,
            role: updated.role,
            mosqueSlug: updated.mosqueSlug,
            mosqueName: updated.mosqueName,
            mosqueArea: updated.mosqueArea,
          });
        }
        setModalOpen(false);
        setEditingUser(null);
        setForm(EMPTY_FORM);
        toast(
          editingSelf && password.length > 0
            ? `Akun "${updated.name}" berhasil diperbarui. Kata sandi baru berlaku untuk masuk berikutnya.`
            : `Akun "${updated.name}" berhasil diperbarui.`,
          'success',
        );
      } else {
        const payload: CreateUserPayload = {
          name,
          email,
          password,
          role: form.role,
          mosqueId: form.mosqueId,
        };
        const created = await api.post<AdminManagedUser>('/admin/users', payload, token);
        setUsers((prev) => [...(prev ?? []), created]);
        setModalOpen(false);
        setForm(EMPTY_FORM);
        toast(`Akun "${created.name}" berhasil dibuat dan siap digunakan untuk masuk.`, 'success');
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

  // ---------------------------------------------------------------- delete
  const openDeleteModal = (u: AdminManagedUser) => {
    if (currentUser?.id === u.id) return;
    setDeleteError(null);
    setDeleteTarget(u);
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
      await api.del<void>(`/admin/users/${deleteTarget.id}`, token);
      const removed = deleteTarget;
      setUsers((prev) => (prev ?? []).filter((u) => u.id !== removed.id));
      setDeleteTarget(null);
      toast(`Akun "${removed.name}" telah dihapus dan tidak dapat digunakan untuk masuk lagi.`, 'success');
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

  // ---------------------------------------------------------------- loading / error
  if (loading && !users) {
    return (
      <AdminShell active="pengguna" subtitle="Administrasi Sistem">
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

  if (error && !users) {
    return (
      <AdminShell active="pengguna" subtitle="Administrasi Sistem">
        <main className="flex-1 flex items-center justify-center px-gutter-md py-20">
          <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat daftar pengguna</h1>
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

  const list = users ?? [];
  const systemAdminCount = list.filter((u) => u.role === SYSTEM_ADMIN_ROLE).length;
  const mosqueAdminCount = list.length - systemAdminCount;
  const editingSelf = editingUser !== null && currentUser?.id === editingUser.id;

  return (
    <AdminShell active="pengguna" subtitle="Administrasi Sistem">
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-xl">
        {/* Page heading */}
        <section
          aria-labelledby="users-heading"
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-gutter-md lg:gap-gutter-lg"
        >
          <div>
            <div className="hidden lg:flex items-center gap-2 mb-2">
              <span className="pill bg-tertiary-container text-on-tertiary-container">
                <Icon name="admin_panel_settings" className="text-[14px]" />
                Admin Sistem
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">{list.length} akun terdaftar</span>
            </div>
            <h1 id="users-heading" className="font-headline text-headline-sm lg:text-headline-lg text-on-surface">
              Kelola Pengguna
            </h1>
            <p className="font-body text-body-sm lg:text-body-lg text-on-surface-variant mt-0.5 lg:mt-1 max-w-prose">
              Tambahkan akun pengurus, perbarui data atau perannya, atau hapus akun yang tidak lagi digunakan. Akun yang
              dibuat dapat langsung digunakan untuk masuk ke Panel Pengurus.
            </p>
          </div>

          <button type="button" onClick={openModal} className="hidden lg:inline-flex btn-primary px-5 shrink-0">
            <Icon name="person_add" className="text-[18px]" />
            Tambah Pengguna
          </button>
        </section>

        {/* Mobile summary row */}
        <div className="lg:hidden grid grid-cols-2 gap-3">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Total Akun</span>
            <p className="font-metric text-metric-md text-on-surface tabular-nums mt-1">{list.length}</p>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-on-surface-variant block">Admin Sistem</span>
            <p className="font-metric text-metric-md text-on-surface tabular-nums mt-1">{systemAdminCount}</p>
          </div>
        </div>

        {/* Mobile add button */}
        <button type="button" onClick={openModal} className="lg:hidden btn-primary w-full">
          <Icon name="person_add" className="text-[18px]" />
          Tambah Pengguna
        </button>

        {/* Desktop summary cards */}
        <section aria-label="Ringkasan Akun" className="hidden lg:grid grid-cols-3 gap-gutter-lg items-stretch">
          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Total Akun</h2>
              <Icon name="group" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{list.length}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Dapat masuk ke Panel Pengurus</p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Pengurus Masjid</h2>
              <Icon name="badge" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{mosqueAdminCount}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Bendahara DKM &amp; Ketua DKM</p>
            </div>
          </article>

          <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-lg text-on-surface-variant">Admin Sistem</h2>
              <Icon name="admin_panel_settings" className="text-[20px] text-secondary shrink-0" />
            </header>
            <div>
              <p className="font-metric text-metric-lg text-on-surface tabular-nums">{systemAdminCount}</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">Dapat mengelola masjid &amp; pengguna</p>
            </div>
          </article>
        </section>

        {/* User list */}
        <section aria-labelledby="user-list-heading" className="flex flex-col gap-3">
          <h2 id="user-list-heading" className="hidden lg:block font-headline text-headline-sm text-on-surface">
            Daftar Pengguna
          </h2>

          {/* Desktop table */}
          <div className="hidden lg:block w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant rounded-md">
            {list.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="group" className="text-[24px]" />
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">Belum ada akun pengguna</h3>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  Gunakan tombol &ldquo;Tambah Pengguna&rdquo; untuk membuat akun pengurus pertama.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Pengguna
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Peran
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant">
                      Masjid
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Dibuat
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-label text-label-md text-on-surface-variant text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {list.map((u) => (
                    <tr key={u.id} className="hover:bg-surface-container-low transition-colors duration-state-change">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary-container text-on-primary-container font-label text-label-md shrink-0"
                            aria-hidden="true"
                          >
                            {initials(u.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-title text-title-sm text-on-surface">{u.name}</div>
                            <div className="font-body text-body-sm text-on-surface-variant break-all">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <RolePill role={u.role} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-body text-body-md text-on-surface">{u.mosqueName}</div>
                        <div className="font-body text-body-sm text-on-surface-variant mt-0.5">{u.mosqueArea}</div>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <span className="font-body text-body-md text-on-surface-variant">
                          {formatDateFromIsoWib(u.createdAt)}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            aria-label={`Edit pengguna ${u.name}`}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-outline-variant bg-surface-container-lowest text-on-surface rounded hover:bg-surface-container font-label text-label-sm transition-colors"
                          >
                            <Icon name="edit" className="text-[16px]" />
                            Edit
                          </button>
                          {currentUser?.id === u.id ? (
                            <span className="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-sm">
                              Akun Anda
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openDeleteModal(u)}
                              aria-label={`Hapus pengguna ${u.name}`}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 border border-danger/30 bg-surface-container-lowest text-on-danger-container rounded hover:bg-danger-container font-label text-label-sm transition-colors"
                            >
                              <Icon name="delete" className="text-[16px]" />
                              Hapus
                            </button>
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
          <div aria-label="Daftar Pengguna" className="lg:hidden flex flex-col gap-3">
            {list.length === 0 && (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 text-center flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="group" className="text-[22px]" />
                </span>
                <h3 className="font-headline text-title-md text-on-surface">Belum ada akun pengguna</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Buat akun pengurus untuk setiap masjid.
                </p>
              </div>
            )}
            {list.map((u) => (
              <article
                key={u.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-on-primary-container font-label text-label-md shrink-0"
                      aria-hidden="true"
                    >
                      {initials(u.name)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-title text-title-sm text-on-surface">{u.name}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant break-all">{u.email}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-outline-variant">
                  <div className="min-w-0">
                    <p className="font-body text-body-sm text-on-surface">{u.mosqueName}</p>
                    <p className="font-body text-body-sm text-on-surface-variant">{u.mosqueArea}</p>
                  </div>
                  <RolePill role={u.role} />
                </div>
                <div className="pt-2.5 border-t border-outline-variant flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    aria-label={`Edit pengguna ${u.name}`}
                    className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
                  >
                    <Icon name="edit" className="text-[18px]" />
                    Edit
                  </button>
                  {currentUser?.id === u.id ? (
                    <span className="inline-flex items-center justify-center flex-1 min-h-[40px] px-3 py-2 rounded border border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md">
                      Akun Anda
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openDeleteModal(u)}
                      aria-label={`Hapus pengguna ${u.name}`}
                      className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 py-2 rounded border border-danger/30 bg-surface-container-lowest text-on-danger-container hover:bg-danger-container font-label text-label-md transition-colors"
                    >
                      <Icon name="delete" className="text-[18px]" />
                      Hapus
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* ================================================================ Add / edit user modal */}
      <Modal open={modalOpen} onClose={closeModal} labelledBy="user-form-title" panelClassName="sm:max-w-md">
        <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-3">
            <div>
              <h2 id="user-form-title" className="font-headline text-title-lg text-on-surface">
                {editingUser ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {editingUser
                  ? 'Perbarui data akun, peran, masjid, atau kata sandi pengurus.'
                  : 'Akun dapat langsung digunakan untuk masuk ke Panel Pengurus.'}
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
              <label htmlFor="user-name" className="font-label text-label-md text-on-surface block mb-1">
                Nama Lengkap
              </label>
              <input
                id="user-name"
                type="text"
                required
                maxLength={120}
                autoFocus
                placeholder="Contoh: H. Abdullah Rahman"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                disabled={saving}
                className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="user-email" className="font-label text-label-md text-on-surface block mb-1">
                Email
              </label>
              <input
                id="user-email"
                type="email"
                required
                inputMode="email"
                autoComplete="off"
                maxLength={160}
                placeholder="nama@masjid.id"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                disabled={saving}
                className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
              />
              <p className="font-body text-[11px] text-on-surface-variant mt-1">
                Email dipakai untuk masuk dan harus unik di seluruh portal.
              </p>
            </div>

            <div>
              <label htmlFor="user-password" className="font-label text-label-md text-on-surface block mb-1">
                {editingUser ? 'Kata Sandi Baru' : 'Kata Sandi'}
                {editingUser && <span className="text-on-surface-variant font-normal"> (opsional)</span>}
              </label>
              <div className="relative">
                <input
                  id="user-password"
                  type={showPassword ? 'text' : 'password'}
                  required={!editingUser}
                  autoComplete="new-password"
                  maxLength={100}
                  placeholder={editingUser ? 'Biarkan kosong jika tidak diubah' : 'Minimal 8 karakter'}
                  value={form.password}
                  onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  disabled={saving}
                  className="w-full min-h-[44px] pl-3 pr-12 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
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
              <p className="font-body text-[11px] text-on-surface-variant mt-1">
                {editingUser
                  ? 'Isi minimal 8 karakter hanya jika ingin mengganti kata sandi. Kosongkan untuk mempertahankan kata sandi saat ini.'
                  : 'Minimal 8 karakter. Sampaikan kata sandi kepada pengurus melalui jalur yang aman.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="user-role" className="font-label text-label-md text-on-surface block mb-1">
                  Peran
                </label>
                <select
                  id="user-role"
                  value={form.role}
                  onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
                  disabled={saving || editingSelf}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="user-mosque" className="font-label text-label-md text-on-surface block mb-1">
                  Masjid
                </label>
                <select
                  id="user-mosque"
                  value={form.mosqueId ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, mosqueId: Number(e.target.value) || null }))}
                  disabled={saving || mosques.length === 0}
                  className="w-full min-h-[44px] px-3 py-2 bg-surface-container-low border border-outline-variant rounded-input text-body-md text-on-surface focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 disabled:opacity-60"
                >
                  {mosques.length === 0 && <option value="">Belum ada masjid</option>}
                  {mosques.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="font-body text-[11px] text-on-surface-variant -mt-1">
              {editingSelf
                ? 'Peran akun Anda sendiri tidak dapat diubah dari menu ini agar akses Admin Sistem tetap tersedia.'
                : form.role === SYSTEM_ADMIN_ROLE
                  ? 'Admin Sistem dapat menambah, mengubah, dan menghapus masjid serta mengelola akun pengurus di seluruh portal.'
                  : form.role === KETUA_ROLE
                    ? 'Ketua DKM bertugas menyetujui dan mempublikasikan transaksi yang diajukan Bendahara DKM.'
                    : form.role === BENDAHARA_ROLE
                      ? 'Bendahara DKM bertugas mencatat transaksi dan mengajukannya untuk disetujui Ketua DKM.'
                      : 'Akun akan terhubung ke masjid yang dipilih dan mengelola publikasi masjid tersebut.'}
            </p>

            <button
              type="submit"
              className="mt-1 w-full btn-primary px-4"
              disabled={saving || mosques.length === 0}
            >
              {saving ? (
                <>
                  <Spinner />
                  Menyimpan…
                </>
              ) : editingUser ? (
                'Simpan Perubahan'
              ) : (
                'Simpan & Buat Akun'
              )}
            </button>
          </form>
        </div>
      </Modal>

      {/* ================================================================ Delete user modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={closeDeleteModal}
        labelledBy="delete-user-title"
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
                  <h2 id="delete-user-title" className="font-headline text-title-lg text-on-surface">
                    Hapus Pengguna?
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5 break-all">
                    {deleteTarget.name} · {deleteTarget.email}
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
              Akun dengan peran <strong>{deleteTarget.role}</strong> di {deleteTarget.mosqueName} akan dihapus permanen
              dan tidak dapat digunakan untuk masuk lagi. Riwayat transaksi yang pernah dicatat tetap tersimpan di
              portal.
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
