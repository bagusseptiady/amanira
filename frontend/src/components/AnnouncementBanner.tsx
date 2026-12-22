import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { PublicAnnouncement, PublicPortalContent } from '../api/types';
import { Icon } from './Icon';

const ROTATE_MS = 6000;

/**
 * Banner pengumuman masjid di bagian atas portal publik. Mengambil pengumuman aktif dari
 * /api/mosques/{slug}/content dan menampilkannya sebagai carousel (gambar + judul + subjudul).
 */
export function AnnouncementBanner({ slug }: { slug: string }) {
  const [items, setItems] = useState<PublicAnnouncement[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setItems([]);
    setIndex(0);
    api
      .get<PublicPortalContent>(`/mosques/${slug}/content`)
      .then((content) => {
        if (!cancelled) setItems(content.announcements);
      })
      .catch(() => {
        // Banner pengumuman bersifat tambahan; kegagalan tidak mengganggu halaman utama.
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [items.length, paused]);

  if (items.length === 0) return null;

  const active = items[Math.min(index, items.length - 1)];
  const prev = () => setIndex((i) => (i - 1 + items.length) % items.length);
  const next = () => setIndex((i) => (i + 1) % items.length);
  const internalLink = !!active.linkUrl && active.linkUrl.startsWith('/') && !active.linkUrl.startsWith('//');
  const externalLink = !!active.linkUrl && /^https?:\/\//i.test(active.linkUrl);

  return (
    <section
      aria-label="Pengumuman Masjid"
      aria-roledescription="carousel"
      className="no-print w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl pt-gutter-md lg:pt-gutter-lg"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative overflow-hidden rounded-lg border border-outline-variant bg-primary text-on-primary shadow-card">
        <div key={active.id} className="relative h-[176px] sm:h-[200px] lg:h-[224px] animate-fade-in">
          <img
            src={active.imageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-primary via-primary/90 to-primary/25"
            aria-hidden="true"
          />
          {/* Padding kiri/kanan memberi ruang untuk tombol panah agar tidak menutupi teks banner. */}
          <div className="relative h-full flex flex-col justify-center gap-1.5 lg:gap-2 pl-14 sm:pl-16 lg:pl-20 pr-14 sm:pr-16 lg:pr-20 max-w-full sm:max-w-[88%] lg:max-w-[74%]">
            <span className="inline-flex items-center gap-1.5 w-fit rounded-full bg-tertiary text-on-tertiary px-2.5 py-0.5 font-label text-label-sm">
              <Icon name="campaign" className="text-[14px]" />
              Pengumuman
            </span>
            <h2 className="font-headline text-title-lg lg:text-headline-sm text-on-primary line-clamp-2">
              {active.title}
            </h2>
            {active.subtitle && (
              <p className="font-body text-body-sm lg:text-body-md text-on-primary/85 line-clamp-2 lg:line-clamp-3">
                {active.subtitle}
              </p>
            )}
            {internalLink && active.linkUrl && (
              <Link
                to={active.linkUrl}
                className="inline-flex items-center gap-1 w-fit mt-0.5 font-label text-label-md lg:text-label-lg text-tertiary hover:text-on-primary transition-colors"
              >
                Selengkapnya
                <Icon name="arrow_forward" className="text-[16px]" />
              </Link>
            )}
            {externalLink && active.linkUrl && (
              <a
                href={active.linkUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 w-fit mt-0.5 font-label text-label-md lg:text-label-lg text-tertiary hover:text-on-primary transition-colors"
              >
                Selengkapnya
                <Icon name="open_in_new" className="text-[16px]" />
              </a>
            )}
          </div>
        </div>

        {items.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Pengumuman sebelumnya"
              onClick={prev}
              className="absolute left-2 lg:left-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-primary/60 text-on-primary hover:bg-primary/90 backdrop-blur transition-colors"
            >
              <Icon name="chevron_left" className="text-[22px]" />
            </button>
            <button
              type="button"
              aria-label="Pengumuman berikutnya"
              onClick={next}
              className="absolute right-2 lg:right-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-primary/60 text-on-primary hover:bg-primary/90 backdrop-blur transition-colors"
            >
              <Icon name="chevron_right" className="text-[22px]" />
            </button>
            <div className="absolute bottom-3 right-3 lg:right-4 flex items-center gap-1.5">
              {items.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Tampilkan pengumuman ${i + 1}: ${item.title}`}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    i === index ? 'w-5 bg-tertiary' : 'w-1.5 bg-on-primary/50 hover:bg-on-primary/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
