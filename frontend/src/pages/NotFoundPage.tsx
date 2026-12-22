import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';

export function NotFoundPage() {
  return (
    <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-20 lg:py-28 flex items-center justify-center">
      <div className="card max-w-md w-full p-gutter-lg text-center flex flex-col items-center gap-3">
        <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
          <Icon name="search_off" className="text-[26px]" />
        </span>
        <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">404</p>
        <h1 className="font-headline text-headline-sm text-on-surface">Halaman tidak ditemukan</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Halaman yang Anda cari tidak tersedia atau telah dipindahkan. Kembali ke beranda untuk melihat ringkasan
          keuangan masjid.
        </p>
        <Link to="/" className="btn-primary mt-1">
          <Icon name="home" className="text-[18px]" />
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}
