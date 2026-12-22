import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import {
  KETUA_ROLE,
  SYSTEM_ADMIN_ROLE,
  type AdminAnnouncement,
  type AdminMosque,
  type AdminPhoto,
  type AdminPortalContent,
  type AdminQris,
  type AdminQrisDonation,
} from '../api/types';
import { AdminShell } from '../components/AdminShell';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTimeWib, formatRupiah } from '../lib/format';

type TabKey = 'banner' | 'galeri' | 'qris' | 'donasi';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Format gambar harus JPG, PNG, atau WEBP.';
  if (file.size > MAX_IMAGE_BYTES) return 'Ukuran gambar maksimal 5 MB.';
  return null;
}

function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

function donationStatusMeta(status: string): { label: string; icon: string; pill: string } {
  switch (status) {
    case 'verified':
      return { label: 'Terverifikasi', icon: 'fact_check', pill: 'bg-primary-container text-on-primary-container' };
    case 'published':
      return { label: 'Dipublikasikan', icon: 'verified', pill: 'bg-success-container text-on-success-container' };
    case 'rejected':
      return { label: 'Ditolak Bendahara', icon: 'block', pill: 'bg-danger-container text-on-danger-container' };
    default:
      return { label: 'Menunggu Verifikasi', icon: 'hourglass_top', pill: 'bg-tertiary-container text-on-tertiary-container' };
  }
}

function ModalHeader({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-gutter-md lg:px-gutter-lg py-4 border-b border-outline-variant sticky top-0 bg-surface-container-lowest z-10">
      <h2 id={id} className="font-headline text-title-lg text-on-surface">
        {title}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup"
        className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface-variant hover:bg-surface-container transition-colors"
      >
        <Icon name="close" className="text-[22px]" />
      </button>
    </div>
  );
}

function ModalFooter({
  saving,
  submitLabel,
  onClose,
}: {
  saving: boolean;
  submitLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-2 px-gutter-md lg:px-gutter-lg py-3.5 border-t border-outline-variant sticky bottom-0 bg-surface-container-lowest z-10">
      <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
        Batal
      </button>
      <button type="submit" className="btn-primary" disabled={saving}>
        {saving ? (
          <>
            <Spinner />
            Menyimpan…
          </>
        ) : (
          submitLabel
        )}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- banner form modal
function BannerModal({
  open,
  target,
  token,
  query,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  open: boolean;
  target: AdminAnnouncement | null;
  token: string;
  query: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onUnauthorized: () => void;
}) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(target?.title ?? '');
    setSubtitle(target?.subtitle ?? '');
    setLinkUrl(target?.linkUrl ?? '');
    setIsActive(target?.isActive ?? true);
    setFile(null);
    setPreviewUrl(null);
    setFormError(null);
    setSaving(false);
  }, [open, target]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const isEdit = target != null;

  const handleFile = (f: File | null) => {
    if (f) {
      const problem = validateImageFile(f);
      if (problem) {
        setFormError(problem);
        setFile(null);
        setPreviewUrl(null);
        return;
      }
    }
    setFormError(null);
    setFile(f);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setFormError('Judul banner minimal 3 karakter.');
      return;
    }
    if (!isEdit && !file) {
      setFormError('Pilih gambar banner terlebih dahulu.');
      return;
    }

    const form = new FormData();
    form.append('title', cleanTitle);
    form.append('subtitle', subtitle.trim());
    form.append('linkUrl', linkUrl.trim());
    form.append('isActive', String(isActive));
    if (file) form.append('image', file);

    setSaving(true);
    try {
      if (isEdit && target) {
        await api.putForm<AdminAnnouncement>(`/admin/content/banners/${target.id}${query}`, form, token);
        await onSaved('Banner pengumuman diperbarui.');
      } else {
        await api.postForm<AdminAnnouncement>(`/admin/content/banners${query}`, form, token);
        await onSaved('Banner pengumuman ditambahkan.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !saving && onClose()} labelledBy="banner-modal-title" panelClassName="sm:!max-w-lg">
      <form onSubmit={handleSubmit} className="flex flex-col" noValidate>
        <ModalHeader
          id="banner-modal-title"
          title={isEdit ? 'Ubah Banner Pengumuman' : 'Tambah Banner Pengumuman'}
          onClose={() => !saving && onClose()}
        />
        <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-3.5">
          <div>
            <label htmlFor="banner-title" className="field-label">
              Judul Banner
            </label>
            <input
              id="banner-title"
              type="text"
              className="field-input"
              maxLength={120}
              required
              placeholder="Mis. Kegiatan Ramadan 1447 H"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="banner-subtitle" className="field-label">
              Subjudul <span className="font-normal text-on-surface-variant/80">(opsional)</span>
            </label>
            <textarea
              id="banner-subtitle"
              className="field-input resize-none"
              rows={2}
              maxLength={240}
              placeholder="Keterangan singkat kegiatan atau ucapan"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="banner-link" className="field-label">
              Tautan <span className="font-normal text-on-surface-variant/80">(opsional)</span>
            </label>
            <input
              id="banner-link"
              type="text"
              className="field-input"
              maxLength={300}
              placeholder="/laporan atau https://…"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Gunakan /halaman untuk halaman portal ini, atau https://… untuk situs luar.
            </p>
          </div>
          <div>
            <label htmlFor="banner-image" className="field-label">
              Gambar Banner {isEdit ? <span className="font-normal text-on-surface-variant/80">(biarkan kosong bila tidak diganti)</span> : null}
            </label>
            <input
              id="banner-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              className="block w-full text-body-sm text-on-surface-variant file:mr-3 file:py-2 file:px-3.5 file:rounded file:border-0 file:bg-secondary file:text-on-secondary file:font-label file:text-label-md hover:file:bg-primary file:cursor-pointer"
            />
            <p className="font-body text-body-sm text-on-surface-variant mt-1">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pratinjau banner"
                className="mt-2.5 w-full h-36 object-cover rounded-md border border-outline-variant"
              />
            ) : isEdit && target ? (
              <img
                src={target.imageUrl}
                alt="Gambar banner saat ini"
                className="mt-2.5 w-full h-36 object-cover rounded-md border border-outline-variant"
              />
            ) : null}
          </div>
          <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-secondary"
            />
            <span className="font-body text-body-md text-on-surface">Tampilkan banner di portal publik</span>
          </label>
          {formError && (
            <p role="alert" className="font-body text-body-sm text-on-danger-container bg-danger-container rounded px-3 py-2">
              {formError}
            </p>
          )}
        </div>
        <ModalFooter saving={saving} submitLabel={isEdit ? 'Simpan Perubahan' : 'Unggah Banner'} onClose={onClose} />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- photo modal
function PhotoModal({
  open,
  target,
  token,
  query,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  open: boolean;
  target: AdminPhoto | null;
  token: string;
  query: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onUnauthorized: () => void;
}) {
  const [caption, setCaption] = useState('');
  const [isCover, setIsCover] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCaption(target?.caption ?? '');
    setIsCover(target?.isCover ?? false);
    setFile(null);
    setPreviewUrl(null);
    setFormError(null);
    setSaving(false);
  }, [open, target]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const isEdit = target != null;

  const handleFile = (f: File | null) => {
    if (f) {
      const problem = validateImageFile(f);
      if (problem) {
        setFormError(problem);
        setFile(null);
        setPreviewUrl(null);
        return;
      }
    }
    setFormError(null);
    setFile(f);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (!isEdit && !file) {
      setFormError('Pilih foto masjid terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      if (isEdit && target) {
        await api.put<AdminPhoto>(
          `/admin/content/photos/${target.id}${query}`,
          { caption: caption.trim() || null, isCover },
          token,
        );
        await onSaved('Foto masjid diperbarui.');
      } else if (file) {
        const form = new FormData();
        form.append('caption', caption.trim());
        form.append('isCover', String(isCover));
        form.append('image', file);
        await api.postForm<AdminPhoto>(`/admin/content/photos${query}`, form, token);
        await onSaved('Foto masjid diunggah.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !saving && onClose()} labelledBy="photo-modal-title" panelClassName="sm:!max-w-lg">
      <form onSubmit={handleSubmit} className="flex flex-col" noValidate>
        <ModalHeader
          id="photo-modal-title"
          title={isEdit ? 'Ubah Foto Masjid' : 'Unggah Foto Masjid'}
          onClose={() => !saving && onClose()}
        />
        <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-3.5">
          {isEdit && target ? (
            <img
              src={target.imageUrl}
              alt={target.caption || 'Foto masjid'}
              className="w-full h-44 object-cover rounded-md border border-outline-variant"
            />
          ) : (
            <>
              <div>
                <label htmlFor="photo-file" className="field-label">
                  File Foto
                </label>
                <input
                  id="photo-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-body-sm text-on-surface-variant file:mr-3 file:py-2 file:px-3.5 file:rounded file:border-0 file:bg-secondary file:text-on-secondary file:font-label file:text-label-md hover:file:bg-primary file:cursor-pointer"
                />
                <p className="font-body text-body-sm text-on-surface-variant mt-1">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
              </div>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Pratinjau foto"
                  className="w-full h-44 object-cover rounded-md border border-outline-variant"
                />
              )}
            </>
          )}
          <div>
            <label htmlFor="photo-caption" className="field-label">
              Keterangan Foto <span className="font-normal text-on-surface-variant/80">(opsional)</span>
            </label>
            <input
              id="photo-caption"
              type="text"
              className="field-input"
              maxLength={200}
              placeholder="Mis. Suasana kajian ba'da Maghrib"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={isCover}
              onChange={(e) => setIsCover(e.target.checked)}
              className="w-4 h-4 accent-secondary"
            />
            <span className="font-body text-body-md text-on-surface">
              Jadikan foto sampul (tampil sebagai gambar utama portal)
            </span>
          </label>
          {!isEdit && (
            <p className="font-body text-body-sm text-on-surface-variant -mt-2">
              Foto pertama yang diunggah otomatis menjadi foto sampul.
            </p>
          )}
          {formError && (
            <p role="alert" className="font-body text-body-sm text-on-danger-container bg-danger-container rounded px-3 py-2">
              {formError}
            </p>
          )}
        </div>
        <ModalFooter saving={saving} submitLabel={isEdit ? 'Simpan Perubahan' : 'Unggah Foto'} onClose={onClose} />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- QRIS panel
function QrisPanel({
  token,
  query,
  qris,
  readOnly,
  onSaved,
  onUnauthorized,
  onAskDelete,
}: {
  token: string;
  query: string;
  qris: AdminQris;
  readOnly: boolean;
  onSaved: (message: string) => Promise<void> | void;
  onUnauthorized: () => void;
  onAskDelete: (action: () => Promise<void>) => void;
}) {
  const [merchantName, setMerchantName] = useState(qris.merchantName ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMerchantName(qris.merchantName ?? '');
    setFile(null);
    setPreviewUrl(null);
    setFormError(null);
  }, [qris.imageUrl, qris.merchantName]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (f: File | null) => {
    if (f) {
      const problem = validateImageFile(f);
      if (problem) {
        setFormError(problem);
        setFile(null);
        setPreviewUrl(null);
        return;
      }
    }
    setFormError(null);
    setFile(f);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || readOnly) return;
    setFormError(null);

    if (!qris.imageUrl && !file) {
      setFormError('Pilih gambar QRIS terlebih dahulu.');
      return;
    }

    const form = new FormData();
    form.append('merchantName', merchantName.trim());
    if (file) form.append('image', file);

    setSaving(true);
    try {
      await api.putForm<AdminQris>(`/admin/content/qris${query}`, form, token);
      setFile(null);
      setPreviewUrl(null);
      await onSaved(qris.imageUrl ? 'QRIS sedekah/infak diperbarui.' : 'QRIS sedekah/infak diaktifkan.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const askDelete = () => {
    onAskDelete(async () => {
      await api.del<void>(`/admin/content/qris${query}`, token);
      await onSaved('QRIS sedekah/infak dihapus dari portal publik.');
    });
  };

  const currentImage = previewUrl || qris.imageUrl;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md lg:gap-gutter-lg items-start">
      <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-3">
        <div>
          <h2 className="font-headline text-title-lg text-on-surface">Tampilan QRIS Publik</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Ditampilkan pada bagian &ldquo;Sedekah &amp; Infak via QRIS&rdquo; di beranda portal publik.
          </p>
        </div>
        {currentImage ? (
          <div className="bg-surface-container-low border border-outline-variant rounded-md p-3 flex flex-col items-center gap-2">
            <img src={currentImage} alt="QRIS masjid" className="w-full max-w-[260px] aspect-square object-contain rounded bg-white" />
            <p className="font-label text-label-md text-on-surface text-center">
              {merchantName.trim() || qris.merchantName || 'QRIS Masjid'}
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-outline-variant bg-surface-container-low p-8 flex flex-col items-center gap-2 text-center">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
              <Icon name="qr_code_2" className="text-[26px]" />
            </span>
            <p className="font-title text-title-sm text-on-surface">QRIS belum diaktifkan</p>
            <p className="font-body text-body-sm text-on-surface-variant">
              Unggah gambar QRIS resmi masjid agar jamaah dapat bersedekah dan berinfak melalui portal.
            </p>
          </div>
        )}
        {qris.imageUrl && !readOnly && (
          <button
            type="button"
            onClick={askDelete}
            className="btn-secondary !text-on-danger-container !border-danger/30 hover:!bg-danger-container self-start"
          >
            <Icon name="delete" className="text-[18px]" />
            Hapus QRIS dari Portal
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-3.5"
        noValidate
      >
        <div>
          <h2 className="font-headline text-title-lg text-on-surface">
            {qris.imageUrl ? 'Perbarui QRIS' : 'Aktifkan QRIS'}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Gunakan gambar QRIS statis dari bank atau e-wallet resmi masjid (JPG/PNG/WEBP, maks. 5 MB).
          </p>
        </div>

        <div>
          <label htmlFor="qris-merchant" className="field-label">
            Nama Merchant QRIS <span className="font-normal text-on-surface-variant/80">(opsional)</span>
          </label>
          <input
            id="qris-merchant"
            type="text"
            className="field-input"
            maxLength={120}
            placeholder="Mis. Masjid Al-Ikhlas Tebet"
            value={merchantName}
            onChange={(e) => setMerchantName(e.target.value)}
            disabled={readOnly}
          />
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Bila dikosongkan, portal menampilkan nama masjid.
          </p>
        </div>

        <div>
          <label htmlFor="qris-file" className="field-label">
            Gambar QRIS {qris.imageUrl ? <span className="font-normal text-on-surface-variant/80">(biarkan kosong bila tidak diganti)</span> : null}
          </label>
          <input
            id="qris-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            disabled={readOnly}
            className="block w-full text-body-sm text-on-surface-variant file:mr-3 file:py-2 file:px-3.5 file:rounded file:border-0 file:bg-secondary file:text-on-secondary file:font-label file:text-label-md hover:file:bg-primary file:cursor-pointer disabled:opacity-60"
          />
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Pratinjau QRIS"
              className="mt-2.5 w-40 h-40 object-contain rounded-md border border-outline-variant bg-white p-1"
            />
          )}
        </div>

        <div className="rounded-md bg-primary-container/60 border border-secondary/15 p-3.5 font-body text-body-sm text-on-primary-container flex gap-2.5">
          <Icon name="info" className="text-[18px] shrink-0 mt-0.5" />
          <p>
            Jamaah memindai QRIS lalu mengisi konfirmasi pembayaran di portal publik. Konfirmasi masuk ke menu{' '}
            <strong>Donasi QRIS</strong> untuk diverifikasi <strong>Bendahara DKM</strong>; setelah diverifikasi,
            transaksi pemasukan berstatus <strong>pending</strong> masuk antrean dan disetujui &amp; dipublikasikan
            oleh <strong>Ketua DKM</strong>. Tidak diperlukan kredensial payment gateway.
          </p>
        </div>

        {formError && (
          <p role="alert" className="font-body text-body-sm text-on-danger-container bg-danger-container rounded px-3 py-2">
            {formError}
          </p>
        )}

        {!readOnly && (
          <div className="flex items-center justify-end gap-2">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner />
                  Menyimpan…
                </>
              ) : (
                <>
                  <Icon name="save" className="text-[18px]" />
                  {qris.imageUrl ? 'Simpan Perubahan' : 'Aktifkan QRIS'}
                </>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- page
export function AdminContentPage() {
  const { token, user, logout } = useAuth();
  const toast = useToast();
  const isSystemAdmin = user?.role === SYSTEM_ADMIN_ROLE;

  const [mosques, setMosques] = useState<AdminMosque[]>([]);
  const [mosqueId, setMosqueId] = useState<number | null>(null);
  const [content, setContent] = useState<AdminPortalContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('banner');

  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [bannerToEdit, setBannerToEdit] = useState<AdminAnnouncement | null>(null);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoToEdit, setPhotoToEdit] = useState<AdminPhoto | null>(null);

  const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => Promise<void> } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [donationBusyId, setDonationBusyId] = useState<number | null>(null);

  const handleUnauthorized = useCallback(() => {
    logout();
    window.location.assign('/pengurus/login');
  }, [logout]);

  // Admin Sistem memilih masjid yang akan dikelola; Ketua DKM selalu memakai masjid sendiri.
  useEffect(() => {
    if (!token || !isSystemAdmin) return;
    let cancelled = false;
    api
      .get<AdminMosque[]>('/admin/mosques', token)
      .then((rows) => {
        if (cancelled) return;
        const editable = rows.filter((m) => !m.subscription.isDemo);
        setMosques(editable);
        setMosqueId((cur) => (cur && editable.some((m) => m.id === cur) ? cur : editable[0]?.id ?? null));
        if (editable.length === 0) setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        setError(errorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, isSystemAdmin, handleUnauthorized]);

  const query = isSystemAdmin && mosqueId ? `?mosqueId=${mosqueId}` : '';

  const loadContent = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (isSystemAdmin && !mosqueId) {
        setContent(null);
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.get<AdminPortalContent>(`/admin/content${query}`, token);
        setContent(res);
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
    [token, isSystemAdmin, mosqueId, query, handleUnauthorized, toast],
  );

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const afterSave = useCallback(
    async (message: string) => {
      await loadContent(true);
      toast(message, 'success');
    },
    [loadContent, toast],
  );

  const closeBannerModal = () => {
    setBannerModalOpen(false);
    setBannerToEdit(null);
  };
  const closePhotoModal = () => {
    setPhotoModalOpen(false);
    setPhotoToEdit(null);
  };

  const askDeleteBanner = (banner: AdminAnnouncement) => {
    setConfirm({
      title: 'Hapus Banner Pengumuman?',
      message: `Banner "${banner.title}" beserta gambarnya akan dihapus dari portal publik.`,
      action: async () => {
        await api.del<void>(`/admin/content/banners/${banner.id}${query}`, token);
        await loadContent(true);
        toast('Banner pengumuman dihapus.', 'success');
      },
    });
  };

  const askDeletePhoto = (photo: AdminPhoto) => {
    setConfirm({
      title: 'Hapus Foto Masjid?',
      message: photo.isCover
        ? 'Foto sampul ini akan dihapus. Foto berikutnya (bila ada) akan dijadikan sampul baru.'
        : 'Foto ini akan dihapus dari galeri masjid.',
      action: async () => {
        await api.del<void>(`/admin/content/photos/${photo.id}${query}`, token);
        await loadContent(true);
        toast('Foto masjid dihapus.', 'success');
      },
    });
  };

  const makeCover = async (photo: AdminPhoto) => {
    if (!token) return;
    try {
      await api.put<AdminPhoto>(
        `/admin/content/photos/${photo.id}${query}`,
        { caption: photo.caption, isCover: true },
        token,
      );
      await loadContent(true);
      toast('Foto sampul portal diperbarui.', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      toast(errorMessage(err), 'error');
    }
  };

  const handleConfirm = async () => {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await confirm.action();
      setConfirm(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      toast(errorMessage(err), 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleDonationAction = async (donation: AdminQrisDonation, action: 'verify' | 'reject') => {
    if (!token || donationBusyId !== null) return;
    setDonationBusyId(donation.id);
    try {
      await api.post<AdminQrisDonation>(`/admin/donations/${donation.id}/${action}`, undefined, token);
      await loadContent(true);
      toast(
        action === 'verify'
          ? `Donasi ${formatRupiah(donation.amount)} diverifikasi dan diajukan ke Ketua DKM untuk disetujui.`
          : `Konfirmasi donasi ${donation.reference} ditolak.`,
        action === 'verify' ? 'success' : 'info',
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      toast(errorMessage(err), 'error');
      void loadContent(true);
    } finally {
      setDonationBusyId(null);
    }
  };

  const readOnly = !!content?.isDemo;
  const pendingDonations = content?.donations.filter((d) => d.status === 'pending').length ?? 0;
  const verifiedDonations = content?.donations.filter((d) => d.status === 'verified').length ?? 0;
  const canVerifyDonations = isSystemAdmin && !readOnly;
  const donationBadgeCount = isSystemAdmin ? pendingDonations : verifiedDonations;

  const tabs: { key: TabKey; label: string; icon: string; count?: number }[] = [
    { key: 'banner', label: 'Banner Pengumuman', icon: 'campaign', count: content?.announcements.length },
    { key: 'galeri', label: 'Galeri & Sampul', icon: 'photo_library', count: content?.photos.length },
    { key: 'qris', label: 'QRIS Sedekah/Infak', icon: 'qr_code_2' },
    { key: 'donasi', label: 'Konfirmasi Donasi', icon: 'volunteer_activism', count: donationBadgeCount },
  ];

  return (
    <AdminShell active="konten" subtitle={content?.mosqueName ?? user?.mosqueName ?? 'Konten Portal'}>
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-lg">
        <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Konten Portal Publik</p>
            <h1 className="font-headline text-headline-md lg:text-headline-lg text-on-surface mt-1">
              Banner, Foto Masjid &amp; QRIS
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-1 max-w-2xl">
              Kelola banner pengumuman, galeri foto beserta foto sampul, dan QRIS sedekah/infak yang tampil di
              portal publik {content?.mosqueName ? <strong>{content.mosqueName}</strong> : user?.mosqueName}.
            </p>
          </div>
          {isSystemAdmin && (
            <div className="w-full lg:w-72 shrink-0">
              <label htmlFor="content-mosque-select" className="field-label">
                Pilih Masjid
              </label>
              <select
                id="content-mosque-select"
                value={mosqueId ?? ''}
                onChange={(e) => setMosqueId(e.target.value ? Number(e.target.value) : null)}
                disabled={mosques.length === 0}
                className="field-input !min-h-[44px]"
              >
                {mosques.length === 0 && <option value="">Belum ada masjid</option>}
                {mosques.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.slug}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>

        {readOnly && (
          <div className="rounded-md border border-tertiary/40 bg-tertiary-container text-on-tertiary-container px-4 py-3 flex items-start gap-2.5 font-body text-body-sm">
            <Icon name="lock" className="text-[18px] shrink-0 mt-0.5" />
            <p>Portal demo bersifat baca-saja. Konten di bawah ini adalah contoh bawaan sistem dan tidak dapat diubah.</p>
          </div>
        )}

        {loading && !content ? (
          <div className="flex flex-col gap-3">
            <div className="h-11 w-full max-w-xl rounded bg-surface-container-high animate-pulse" />
            <div className="h-64 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
            <div className="h-40 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
          </div>
        ) : error && !content ? (
          <div className="card p-gutter-lg text-center flex flex-col items-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
              <Icon name="error" className="text-[26px]" />
            </span>
            <h2 className="font-headline text-title-lg text-on-surface">Gagal memuat konten portal</h2>
            <p className="font-body text-body-md text-on-surface-variant">{error}</p>
            <button type="button" className="btn-primary" onClick={() => void loadContent()}>
              <Icon name="refresh" className="text-[18px]" />
              Coba Lagi
            </button>
          </div>
        ) : isSystemAdmin && mosques.length === 0 ? (
          <div className="card p-gutter-lg text-center flex flex-col items-center gap-2">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
              <Icon name="mosque" className="text-[26px]" />
            </span>
            <h2 className="font-headline text-title-lg text-on-surface">Belum ada masjid terdaftar</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Tambahkan masjid terlebih dahulu melalui menu Kelola Masjid sebelum mengelola konten portalnya.
            </p>
          </div>
        ) : content ? (
          <>
            <div
              role="tablist"
              aria-label="Bagian konten portal"
              className="flex items-center gap-1.5 border-b border-outline-variant overflow-x-auto no-scrollbar -mb-1"
            >
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    id={`content-tab-${t.key}`}
                    aria-selected={active}
                    aria-controls={`content-panel-${t.key}`}
                    onClick={() => setTab(t.key)}
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-t font-label text-label-lg whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-secondary text-on-surface bg-surface-container-lowest'
                        : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest/60'
                    }`}
                  >
                    <Icon name={t.icon} className="text-[18px]" />
                    {t.label}
                    {typeof t.count === 'number' && t.count > 0 && (
                      <span
                        className={`ml-0.5 min-w-[20px] px-1.5 rounded-full font-label text-[11px] leading-5 text-center ${
                          active ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* ---------------- Banner pengumuman ---------------- */}
            {tab === 'banner' && (
              <section
                id="content-panel-banner"
                role="tabpanel"
                aria-labelledby="content-tab-banner"
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-on-surface">Banner Pengumuman</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Tampil sebagai carousel di bagian atas portal publik (mis. kegiatan Ramadan, ucapan Idul Fitri).
                    </p>
                  </div>
                  {!readOnly && content.announcements.length < 8 && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setBannerToEdit(null);
                        setBannerModalOpen(true);
                      }}
                    >
                      <Icon name="add_photo_alternate" className="text-[18px]" />
                      Tambah Banner
                    </button>
                  )}
                </div>

                {content.announcements.length === 0 ? (
                  <div className="card p-8 flex flex-col items-center gap-2.5 text-center">
                    <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                      <Icon name="campaign" className="text-[26px]" />
                    </span>
                    <h3 className="font-title text-title-md text-on-surface">Belum ada banner pengumuman</h3>
                    <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                      Unggah banner dengan foto kegiatan agar jamaah melihat informasi terbaru di bagian atas portal publik.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    {content.announcements.map((banner) => (
                      <article
                        key={banner.id}
                        className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[16/7] bg-surface-container">
                          <img src={banner.imageUrl} alt={banner.title} className="w-full h-full object-cover" />
                          <span
                            className={`pill absolute top-2.5 left-2.5 shadow-card ${
                              banner.isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-surface-container-highest text-on-surface-variant'
                            }`}
                          >
                            <Icon name={banner.isActive ? 'visibility' : 'visibility_off'} className="text-[13px]" />
                            {banner.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                          <span className="pill absolute top-2.5 right-2.5 bg-primary/75 text-on-primary backdrop-blur">
                            Urutan {banner.sortOrder}
                          </span>
                        </div>
                        <div className="p-gutter-md flex flex-col gap-2 flex-1">
                          <div>
                            <h3 className="font-title text-title-md text-on-surface">{banner.title}</h3>
                            {banner.subtitle && (
                              <p className="font-body text-body-sm text-on-surface-variant mt-1">{banner.subtitle}</p>
                            )}
                          </div>
                          {banner.linkUrl && (
                            <p className="font-body text-body-sm text-secondary flex items-center gap-1 break-all">
                              <Icon name="link" className="text-[15px] shrink-0" />
                              {banner.linkUrl}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-2 mt-auto border-t border-outline-variant">
                            {!readOnly && (
                              <>
                                <button
                                  type="button"
                                  className="btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-label-md"
                                  onClick={() => {
                                    setBannerToEdit(banner);
                                    setBannerModalOpen(true);
                                  }}
                                >
                                  <Icon name="edit" className="text-[17px]" />
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  className="btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-label-md !text-on-danger-container !border-danger/30 hover:!bg-danger-container"
                                  onClick={() => askDeleteBanner(banner)}
                                >
                                  <Icon name="delete" className="text-[17px]" />
                                  Hapus
                                </button>
                              </>
                            )}
                            <span className="ml-auto font-body text-body-sm text-on-surface-variant">
                              {formatDateTimeWib(banner.createdAt)}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ---------------- Galeri foto ---------------- */}
            {tab === 'galeri' && (
              <section
                id="content-panel-galeri"
                role="tabpanel"
                aria-labelledby="content-tab-galeri"
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-on-surface">Galeri &amp; Foto Sampul Masjid</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Foto sampul menggantikan gambar utama (hero) di beranda dan halaman Tentang Masjid. Semua foto
                      tampil di galeri halaman Tentang Masjid.
                    </p>
                  </div>
                  {!readOnly && content.photos.length < 24 && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setPhotoToEdit(null);
                        setPhotoModalOpen(true);
                      }}
                    >
                      <Icon name="add_photo_alternate" className="text-[18px]" />
                      Unggah Foto
                    </button>
                  )}
                </div>

                {content.photos.length === 0 ? (
                  <div className="card p-8 flex flex-col items-center gap-2.5 text-center">
                    <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                      <Icon name="photo_library" className="text-[26px]" />
                    </span>
                    <h3 className="font-title text-title-md text-on-surface">Belum ada foto masjid</h3>
                    <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                      Unggah foto masjid untuk mengganti gambar bawaan dan mengisi galeri portal publik.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                    {content.photos.map((photo) => (
                      <article
                        key={photo.id}
                        className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[4/3] bg-surface-container">
                          <img
                            src={photo.imageUrl}
                            alt={photo.caption || 'Foto masjid'}
                            className="w-full h-full object-cover"
                          />
                          {photo.isCover && (
                            <span className="pill absolute top-2.5 left-2.5 bg-tertiary text-on-tertiary shadow-card">
                              <Icon name="star" className="text-[13px]" />
                              Foto Sampul
                            </span>
                          )}
                        </div>
                        <div className="p-gutter-md flex flex-col gap-2 flex-1">
                          <p className="font-body text-body-md text-on-surface">
                            {photo.caption || <span className="text-on-surface-variant italic">Tanpa keterangan</span>}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Diunggah {formatDateTimeWib(photo.createdAt)}
                          </p>
                          {!readOnly && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 mt-auto border-t border-outline-variant">
                              {!photo.isCover && (
                                <button
                                  type="button"
                                  className="btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-label-md"
                                  onClick={() => void makeCover(photo)}
                                >
                                  <Icon name="star" className="text-[17px]" />
                                  Jadikan Sampul
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-label-md"
                                onClick={() => {
                                  setPhotoToEdit(photo);
                                  setPhotoModalOpen(true);
                                }}
                              >
                                <Icon name="edit" className="text-[17px]" />
                                Ubah
                              </button>
                              <button
                                type="button"
                                className="btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-label-md !text-on-danger-container !border-danger/30 hover:!bg-danger-container"
                                onClick={() => askDeletePhoto(photo)}
                              >
                                <Icon name="delete" className="text-[17px]" />
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ---------------- QRIS ---------------- */}
            {tab === 'qris' && (
              <section id="content-panel-qris" role="tabpanel" aria-labelledby="content-tab-qris">
                <QrisPanel
                  token={token ?? ''}
                  query={query}
                  qris={content.qris}
                  readOnly={readOnly}
                  onSaved={afterSave}
                  onUnauthorized={handleUnauthorized}
                  onAskDelete={(action) =>
                    setConfirm({
                      title: 'Hapus QRIS dari Portal Publik?',
                      message: 'Bagian QRIS sedekah/infak akan disembunyikan dari portal publik. Konfirmasi donasi yang sudah masuk tetap tersimpan.',
                      action,
                    })
                  }
                />
              </section>
            )}

            {/* ---------------- Konfirmasi donasi QRIS ---------------- */}
            {tab === 'donasi' && (
              <section
                id="content-panel-donasi"
                role="tabpanel"
                aria-labelledby="content-tab-donasi"
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-on-surface">Konfirmasi Donasi QRIS</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Konfirmasi jamaah berstatus <strong>menunggu verifikasi Bendahara DKM</strong>. Setelah
                      diverifikasi, transaksi pemasukan <strong>pending</strong> masuk antrean persetujuan Ketua DKM.
                      Data donatur bersifat privat pengurus dan tidak pernah ditampilkan di portal publik.
                    </p>
                  </div>
                  {user?.role === KETUA_ROLE && verifiedDonations > 0 && (
                    <Link to="/pengurus" className="btn-primary">
                      <Icon name="fact_check" className="text-[18px]" />
                      Buka Antrean Publikasi
                    </Link>
                  )}
                </div>

                {content.donations.length === 0 ? (
                  <div className="card p-8 flex flex-col items-center gap-2.5 text-center">
                    <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                      <Icon name="volunteer_activism" className="text-[26px]" />
                    </span>
                    <h3 className="font-title text-title-md text-on-surface">Belum ada konfirmasi donasi QRIS</h3>
                    <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                      Konfirmasi pembayaran dari jamaah melalui portal publik akan tampil di sini untuk diverifikasi
                      Bendahara DKM; transaksi pemasukannya kemudian disetujui Ketua DKM.
                    </p>
                  </div>
                ) : (
                  <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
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
                            {canVerifyDonations && (
                              <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant text-right">Aksi</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {content.donations.map((d) => {
                            const meta = donationStatusMeta(d.status);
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
                                  <span className="font-body text-body-sm text-on-surface-variant block mt-1 max-w-[170px] break-words">
                                    {d.note}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3.5 align-top font-body text-body-md text-on-surface max-w-[130px] break-words">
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
                                    <span className="font-body text-body-sm text-on-surface-variant">
                                      {d.transactionStatus === 'published' ? 'Sudah dipublikasikan' : 'Menunggu persetujuan Ketua DKM'}
                                    </span>
                                  </>
                                ) : d.status === 'pending' ? (
                                  <span className="font-body text-body-sm text-on-surface-variant">
                                    Belum dibuat
                                  </span>
                                ) : (
                                  <span className="font-body text-body-sm text-on-surface-variant">Tidak dibuat</span>
                                )}
                              </td>
                              <td className="px-3 py-3.5 align-top">
                                <span className={`pill ${meta.pill}`}>
                                  <Icon name={meta.icon} className="text-[13px]" />
                                  {meta.label}
                                </span>
                              </td>
                              {canVerifyDonations && (
                                <td className="px-3 py-3.5 align-top">
                                  {d.status === 'pending' ? (
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        className="btn-secondary !min-h-[36px] !px-3 !py-1.5 !text-label-md whitespace-nowrap"
                                        onClick={() => void handleDonationAction(d, 'reject')}
                                        disabled={donationBusyId !== null}
                                      >
                                        Tolak
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-primary !min-h-[36px] !px-3 !py-1.5 !text-label-md whitespace-nowrap"
                                        onClick={() => void handleDonationAction(d, 'verify')}
                                        disabled={donationBusyId !== null}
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
                      {content.donations.map((d) => {
                        const meta = donationStatusMeta(d.status);
                        return (
                        <div key={d.id} className="p-gutter-md flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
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
                            <span className="font-body text-body-sm text-on-surface-variant break-all">{d.reference}</span>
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
                                ? 'Tanpa transaksi pemasukan.'
                                : 'Transaksi dibuat setelah verifikasi Bendahara DKM.'}
                          </p>
                          {canVerifyDonations && d.status === 'pending' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                className="btn-secondary flex-1 !min-h-[40px]"
                                onClick={() => void handleDonationAction(d, 'reject')}
                                disabled={donationBusyId !== null}
                              >
                                <Icon name="close" className="text-[18px]" />
                                Tolak
                              </button>
                              <button
                                type="button"
                                className="btn-primary flex-1 !min-h-[40px]"
                                onClick={() => void handleDonationAction(d, 'verify')}
                                disabled={donationBusyId !== null}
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
              </section>
            )}
          </>
        ) : null}
      </main>

      {token && (
        <>
          <BannerModal
            open={bannerModalOpen}
            target={bannerToEdit}
            token={token}
            query={query}
            onClose={closeBannerModal}
            onSaved={async (message) => {
              closeBannerModal();
              await afterSave(message);
            }}
            onUnauthorized={handleUnauthorized}
          />
          <PhotoModal
            open={photoModalOpen}
            target={photoToEdit}
            token={token}
            query={query}
            onClose={closePhotoModal}
            onSaved={async (message) => {
              closePhotoModal();
              await afterSave(message);
            }}
            onUnauthorized={handleUnauthorized}
          />
        </>
      )}

      <Modal
        open={confirm != null}
        onClose={() => !confirmBusy && setConfirm(null)}
        labelledBy="confirm-modal-title"
        panelClassName="sm:!max-w-md"
      >
        {confirm && (
          <div className="flex flex-col">
            <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-2.5">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-danger-container text-on-danger-container">
                <Icon name="delete" className="text-[24px]" />
              </span>
              <h2 id="confirm-modal-title" className="font-headline text-title-lg text-on-surface">
                {confirm.title}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">{confirm.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2 px-gutter-md lg:px-gutter-lg py-3.5 border-t border-outline-variant">
              <button type="button" className="btn-secondary" onClick={() => setConfirm(null)} disabled={confirmBusy}>
                Batal
              </button>
              <button type="button" className="btn-primary !bg-danger hover:!bg-danger/90" onClick={() => void handleConfirm()} disabled={confirmBusy}>
                {confirmBusy ? (
                  <>
                    <Spinner />
                    Menghapus…
                  </>
                ) : (
                  <>
                    <Icon name="delete" className="text-[18px]" />
                    Ya, Hapus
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
