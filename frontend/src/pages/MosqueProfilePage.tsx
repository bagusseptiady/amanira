import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { MosqueProfile, PublicPhoto, PublicPortalContent } from '../api/types';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useMosque } from '../context/MosqueContext';
import { dataStatusLabel } from '../lib/tenant';

const DEFAULT_STATEMENT = [
  'Dewan Kemakmuran Masjid (DKM) berkomitmen mengelola dana umat secara amanah dan terbuka. Hanya ringkasan transaksi, kategori, dan laporan yang telah diverifikasi dan disetujui pengurus yang dipublikasikan di portal ini.',
  'Untuk menjaga privasi dan keamanan bersama, data pribadi donatur, nomor rekening bank internal, catatan internal pengurus, serta dokumen bukti transfer tidak ditampilkan di portal publik.',
];

function ContactList({ profile }: { profile: MosqueProfile }) {
  const items = [
    { icon: 'location_on', label: 'Alamat', value: profile.address },
    { icon: 'call', label: 'Telepon Sekretariat', value: profile.phone },
    { icon: 'mail', label: 'Email Resmi', value: profile.email },
    { icon: 'schedule', label: 'Jam Layanan Sekretariat', value: profile.officeHours },
  ].filter((i) => i.value);

  return (
    <dl className="flex flex-col gap-3.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-start gap-3">
          <Icon name={item.icon} className="text-[20px] text-secondary mt-0.5 shrink-0" />
          <div className="min-w-0">
            <dt className="font-label text-label-sm text-on-surface-variant">{item.label}</dt>
            <dd className="font-body text-body-md text-on-surface break-words">{item.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function SocialLinks({ profile }: { profile: MosqueProfile }) {
  const links = [
    { label: profile.instagramLabel, url: profile.instagramUrl },
    { label: profile.youtubeLabel, url: profile.youtubeUrl },
  ].filter((l) => l.label && l.url);

  if (links.length === 0) return null;

  return (
    <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-3">
      <div>
        <h2 className="font-headline text-title-lg text-on-surface">Kanal Informasi Jamaah</h2>
        <p className="font-body text-body-sm text-on-surface-variant mt-1">
          Ikuti jadwal kajian dan pengumuman resmi {profile.name}.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {links.map((l) => (
          <a
            key={l.url}
            href={l.url ?? '#'}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded border border-outline-variant hover:bg-surface-container-low text-body-md text-on-surface transition-colors"
          >
            <span>{l.label}</span>
            <Icon name="open_in_new" className="text-[18px] text-on-surface-variant shrink-0" />
          </a>
        ))}
      </div>
    </article>
  );
}

function StatementCard({ paragraphs, dark = true }: { paragraphs: string[]; dark?: boolean }) {
  const [first, ...rest] = paragraphs.length > 0 ? paragraphs : DEFAULT_STATEMENT;
  return (
    <article className="bg-primary text-on-primary rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Icon name="shield" className="text-[22px] text-tertiary" />
        <h2 className="font-headline text-title-lg lg:text-headline-sm text-on-primary">
          Pernyataan Transparansi &amp; Privasi
        </h2>
      </div>
      <p className="font-body text-body-md text-on-primary/90">{first}</p>
      {rest.map((p, i) => (
        <p key={i} className="font-body text-body-sm text-on-primary/80 border-t border-on-primary/15 pt-3">
          {p}
        </p>
      ))}
    </article>
  );
}

function PeriodCard({ profile }: { profile: MosqueProfile }) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Icon name="calendar_month" className="text-[20px] text-secondary" />
        <h2 className="font-headline text-title-lg text-on-surface">Periode Pelaporan Keuangan</h2>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:gap-4">
        <div className="bg-surface-container-low border border-outline-variant rounded p-3.5 lg:p-4">
          <span className="font-label text-label-sm text-on-surface-variant block">Periode Aktif</span>
          <span className="font-title text-title-md text-on-surface mt-1 block">
            {profile.activePeriodLabel ?? 'Belum tersedia'}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant mt-0.5 block">Diperbarui setiap pekan</span>
        </div>
        <div className="bg-surface-container-low border border-outline-variant rounded p-3.5 lg:p-4">
          <span className="font-label text-label-sm text-on-surface-variant block">Siklus Publikasi</span>
          <span className="font-title text-title-md text-on-surface mt-1 block">
            {profile.reportingCycle ?? 'Bulanan & Tahunan'}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant mt-0.5 block">
            {profile.archiveNote ?? 'Arsip laporan tersedia'}
          </span>
        </div>
      </div>
    </article>
  );
}

function PhotoGallery({
  photos,
  mosqueName,
  onOpen,
}: {
  photos: PublicPhoto[];
  mosqueName: string;
  onOpen: (index: number) => void;
}) {
  if (photos.length === 0) return null;
  return (
    <section
      aria-labelledby="gallery-title"
      className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="gallery-title" className="font-headline text-title-lg lg:text-headline-sm text-on-surface">
            Galeri Masjid
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Dokumentasi suasana dan kegiatan {mosqueName}.
          </p>
        </div>
        <span className="pill bg-surface-container text-on-surface-variant shrink-0">{photos.length} foto</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 lg:gap-gutter-md">
        {photos.map((photo, idx) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => onOpen(idx)}
            aria-label={`Perbesar foto ${idx + 1}${photo.caption ? `: ${photo.caption}` : ''}`}
            className="group relative aspect-[4/3] rounded-md overflow-hidden border border-outline-variant bg-surface-container text-left"
          >
            <img
              src={photo.imageUrl}
              alt={photo.caption || `${mosqueName} ${idx + 1}`}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            {photo.isCover && (
              <span className="pill bg-tertiary text-on-tertiary absolute top-2 left-2 shadow-card">
                <Icon name="star" className="text-[13px]" />
                Sampul
              </span>
            )}
            {photo.caption && (
              <span className="absolute inset-x-0 bottom-0 px-2.5 pt-6 pb-2 bg-gradient-to-t from-primary/90 to-transparent font-body text-body-sm text-on-primary line-clamp-1">
                {photo.caption}
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

export function MosqueProfilePage() {
  const { activeSlug, activeMosque, tenantMode } = useMosque();
  const [profile, setProfile] = useState<MosqueProfile | null>(null);
  const [content, setContent] = useState<PublicPortalContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, portal] = await Promise.all([
        api.get<MosqueProfile>(`/mosques/${activeSlug}`),
        api.get<PublicPortalContent>(`/mosques/${activeSlug}/content`).catch(() => null),
      ]);
      setProfile(res);
      setContent(portal);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeSlug]);

  useEffect(() => {
    setLightboxIndex(null);
    void load();
  }, [load]);

  if (loading && !profile) {
    return (
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="h-64 lg:h-72 rounded-lg bg-surface-container-lowest border border-outline-variant animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-md bg-surface-container-lowest border border-outline-variant animate-pulse" />
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-20 flex items-center justify-center">
        <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
            <Icon name="error" className="text-[26px]" />
          </span>
          <h1 className="font-headline text-headline-sm text-on-surface">Gagal memuat profil masjid</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error}</p>
          <button type="button" className="btn-primary" onClick={() => void load()}>
            <Icon name="refresh" className="text-[18px]" />
            Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  const photos = content?.photos ?? [];
  const image = profile.imageUrl || content?.coverImageUrl || '/images/hero-mosque.jpg';
  const paragraphs = (profile.transparencyStatement ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lightboxPhoto = lightboxIndex != null ? photos[lightboxIndex] : null;

  const openLightbox = (index: number) => setLightboxIndex(index);
  const closeLightbox = () => setLightboxIndex(null);
  const stepLightbox = (dir: number) => {
    if (lightboxIndex == null || photos.length === 0) return;
    setLightboxIndex((lightboxIndex + dir + photos.length) % photos.length);
  };

  return (
    <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-xl">
      {/* ---------------- Mobile ---------------- */}
      <div className="lg:hidden flex flex-col gap-gutter-md">
        <section
          aria-labelledby="m-profile-heading"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden"
        >
          <img src={image} alt={`${profile.name} ${profile.area}`} className="w-full h-44 object-cover" />
          <div className="p-gutter-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="pill bg-primary-container text-on-primary-container px-3 py-1">
                <Icon name="verified" className="text-[13px]" />
                Profil Masjid
              </span>
              <span className="pill bg-tertiary-container text-on-tertiary-container">{dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}</span>
            </div>
            <div>
              <h1 id="m-profile-heading" className="font-display text-display-lg-mobile text-on-surface">
                {profile.name}
              </h1>
              <div className="flex items-start gap-1.5 text-on-surface-variant mt-1">
                <Icon name="location_on" className="text-[16px] text-secondary mt-0.5 shrink-0" />
                <span className="font-body text-body-sm">{profile.area}</span>
              </div>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">{profile.description}</p>
            <div className="grid grid-cols-1 gap-2.5 pt-3 border-t border-outline-variant">
              <Link to="/laporan" className="btn-primary w-full">
                <Icon name="summarize" className="text-[18px]" />
                Lihat Laporan Keuangan
              </Link>
              <Link to="/transaksi" className="btn-secondary w-full">
                Riwayat Transaksi
              </Link>
            </div>
          </div>
        </section>

        <PeriodCard profile={profile} />
        <StatementCard paragraphs={paragraphs} />
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-4">
          <h2 className="font-headline text-title-lg text-on-surface">Kontak Resmi Masjid</h2>
          <ContactList profile={profile} />
        </article>
        <SocialLinks profile={profile} />
      </div>

      {/* ---------------- Desktop ---------------- */}
      <div className="hidden lg:flex flex-col gap-gutter-xl">
        <section
          aria-labelledby="profile-heading"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden grid grid-cols-12"
        >
          <div className="col-span-5 bg-surface-container">
            <img src={image} alt={`${profile.name} ${profile.area}`} className="w-full h-full min-h-[300px] object-cover" />
          </div>
          <div className="col-span-7 p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="pill bg-primary-container text-on-primary-container px-3 py-1">
                  <Icon name="verified" className="text-[14px]" />
                  Profil Masjid Terpublikasi
                </span>
                <span className="pill bg-tertiary-container text-on-tertiary-container">{dataStatusLabel(tenantMode, !!activeMosque?.isDemo)}</span>
              </div>
              <div>
                <h1 id="profile-heading" className="font-display text-display-lg text-on-surface">
                  {profile.name}
                </h1>
                <div className="flex items-start gap-1.5 text-on-surface-variant mt-1">
                  <Icon name="location_on" className="text-[18px] text-secondary mt-0.5 shrink-0" />
                  <span className="font-title text-title-md">{profile.address}</span>
                </div>
              </div>
              <p className="font-body text-body-lg text-on-surface-variant max-w-prose">{profile.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-outline-variant">
              <Link to="/laporan" className="btn-primary px-5">
                <Icon name="summarize" className="text-[18px]" />
                Lihat Laporan Keuangan
              </Link>
              <Link to="/transaksi" className="btn-secondary !bg-surface-container-lowest !text-primary px-4">
                Riwayat Transaksi
              </Link>
            </div>
          </div>
        </section>

        <section aria-label="Informasi dan Transparansi Masjid" className="grid grid-cols-12 gap-gutter-lg items-stretch">
          <div className="col-span-7 flex flex-col gap-gutter-lg">
            <StatementCard paragraphs={paragraphs} />
            <PeriodCard profile={profile} />
          </div>
          <div className="col-span-5 flex flex-col gap-gutter-lg">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-4">
              <h2 className="font-headline text-title-lg text-on-surface">Kontak Resmi Masjid</h2>
              <ContactList profile={profile} />
            </article>
            <SocialLinks profile={profile} />
          </div>
        </section>
      </div>

      <PhotoGallery photos={photos} mosqueName={profile.name} onOpen={openLightbox} />

      <Modal
        open={lightboxPhoto != null}
        onClose={closeLightbox}
        labelledBy="gallery-lightbox-title"
        panelClassName="!max-w-3xl"
      >
        {lightboxPhoto && (
          <div className="flex flex-col">
            <div className="relative bg-primary">
              <img
                src={lightboxPhoto.imageUrl}
                alt={lightboxPhoto.caption || `${profile.name} ${lightboxIndex != null ? lightboxIndex + 1 : ''}`}
                className="w-full max-h-[68vh] object-contain"
              />
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Tutup galeri"
                className="absolute top-2.5 right-2.5 inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary/70 text-on-primary hover:bg-primary transition-colors"
              >
                <Icon name="close" className="text-[22px]" />
              </button>
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => stepLightbox(-1)}
                    aria-label="Foto sebelumnya"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary/70 text-on-primary hover:bg-primary transition-colors"
                  >
                    <Icon name="chevron_left" className="text-[24px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepLightbox(1)}
                    aria-label="Foto berikutnya"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary/70 text-on-primary hover:bg-primary transition-colors"
                  >
                    <Icon name="chevron_right" className="text-[24px]" />
                  </button>
                </>
              )}
            </div>
            <div className="flex items-start justify-between gap-3 p-gutter-md border-t border-outline-variant">
              <div>
                <h2 id="gallery-lightbox-title" className="font-title text-title-md text-on-surface">
                  {lightboxPhoto.caption || `${profile.name}, ${profile.area}`}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {lightboxIndex != null ? `${lightboxIndex + 1} dari ${photos.length} foto` : ''}
                  {lightboxPhoto.isCover ? ' · Foto sampul' : ''}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </main>
  );
}
