const LONG_MONTHS = [
  '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const SHORT_MONTHS = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(Math.abs(n)));
}

/** "Rp48.500.000" (absolute value) */
export function formatRupiah(n: number): string {
  return `Rp${formatNumber(n)}`;
}

/** "+Rp2.500.000" / "-Rp850.000" */
export function formatSigned(n: number): string {
  const sign = n < 0 ? '-' : '+';
  return `${sign}Rp${formatNumber(n)}`;
}

export function formatSignedRupiah(n: number): string {
  const sign = n < 0 ? '-' : '+';
  return `${sign}Rp${formatNumber(n)}`;
}

/** "2.500.000" for table cells where a separate sign is shown */
export function formatAmountOnly(n: number): string {
  return formatNumber(n);
}

export function parseDateOnly(value: string): { y: number; m: number; d: number } {
  const [y, m, d] = value.split('-').map(Number);
  return { y, m, d };
}

/** "12 Des 2026" */
export function formatDateShort(value: string): string {
  const { y, m, d } = parseDateOnly(value);
  return `${String(d).padStart(2, '0')} ${SHORT_MONTHS[m]} ${y}`;
}

/** "12 Desember 2026" */
export function formatDateLong(value: string): string {
  const { y, m, d } = parseDateOnly(value);
  return `${d} ${LONG_MONTHS[m]} ${y}`;
}

/** "Desember 2026" from yyyy-MM */
export function formatMonthLong(periodKey: string): string {
  const [y, m] = periodKey.split('-').map(Number);
  return `${LONG_MONTHS[m]} ${y}`;
}

/** "Des 2026" from yyyy-MM */
export function formatMonthShort(periodKey: string): string {
  const [y, m] = periodKey.split('-').map(Number);
  return `${SHORT_MONTHS[m]} ${y}`;
}

/** Formats an ISO UTC timestamp in WIB (UTC+7). */
export function wibParts(iso: string): { y: number; m: number; d: number; hh: string; mm: string } {
  const wib = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000);
  return {
    y: wib.getUTCFullYear(),
    m: wib.getUTCMonth() + 1,
    d: wib.getUTCDate(),
    hh: String(wib.getUTCHours()).padStart(2, '0'),
    mm: String(wib.getUTCMinutes()).padStart(2, '0'),
  };
}

/** "12 Desember 2026, 14:30 WIB" */
export function formatDateTimeWib(iso: string): string {
  const p = wibParts(iso);
  return `${p.d} ${LONG_MONTHS[p.m]} ${p.y}, ${p.hh}:${p.mm} WIB`;
}

/** "12 Desember 2026 pukul 14:30 WIB" */
export function formatDateTimePukulWib(iso: string): string {
  const p = wibParts(iso);
  return `${p.d} ${LONG_MONTHS[p.m]} ${p.y} pukul ${p.hh}:${p.mm} WIB`;
}

/** "12 Desember 2026" from ISO UTC timestamp, in WIB */
export function formatDateFromIsoWib(iso: string): string {
  const p = wibParts(iso);
  return `${p.d} ${LONG_MONTHS[p.m]} ${p.y}`;
}

/** "Diperbarui 12 Desember 2026, 14:30 WIB" */
export function formatUpdated(iso: string | null | undefined): string {
  if (!iso) return 'Belum ada pembaruan';
  return `Diperbarui ${formatDateTimeWib(iso)}`;
}

/** Strips everything except digits from a rupiah input. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Groups digits with Indonesian thousand separators: "1250000" -> "1.250.000" */
export function groupDigits(digits: string): string {
  const clean = digits.replace(/^0+(?=\d)/, '');
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function todayWibIso(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function txTypeLabel(type: string): string {
  return type;
}
