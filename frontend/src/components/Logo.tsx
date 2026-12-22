import { Link } from 'react-router-dom';

interface LogoMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const MARK_SIZE: Record<NonNullable<LogoMarkProps['size']>, string> = {
  sm: 'w-8 h-8 rounded',
  md: 'w-9 h-9 rounded',
  lg: 'w-11 h-11 rounded-md',
};

const GLYPH_SIZE: Record<NonNullable<LogoMarkProps['size']>, number> = {
  sm: 18,
  md: 20,
  lg: 24,
};

export function LogoMark({ size = 'md', className = '' }: LogoMarkProps) {
  const s = GLYPH_SIZE[size];
  return (
    <span className={`inline-flex items-center justify-center bg-primary text-on-primary shrink-0 ${MARK_SIZE[size]} ${className}`}>
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3L19 8.5V20H5V8.5L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path
          d="M9.5 20V14C9.5 12.6193 10.6193 11.5 12 11.5C13.3807 11.5 14.5 12.6193 14.5 14V20"
          stroke="#D5B77A"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

interface BrandProps {
  to?: string;
  subline?: boolean;
  size?: 'sm' | 'md';
  onClick?: () => void;
}

export function Brand({ to = '/', subline = true, size = 'md', onClick }: BrandProps) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
      aria-label="AMANIRA — Beranda"
    >
      <LogoMark size={size === 'sm' ? 'sm' : 'md'} />
      <span className="flex flex-col">
        <span className={`font-headline font-bold tracking-[0.06em] text-on-surface leading-none ${size === 'sm' ? 'text-[16px]' : 'text-[18px]'}`}>
          AMANIRA
        </span>
        {subline && (
          <span className="hidden sm:block font-body text-[11px] leading-tight text-on-surface-variant mt-1">
            Transparansi Masjid
          </span>
        )}
      </span>
    </Link>
  );
}
