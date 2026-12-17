import type { Lang } from './types';

export const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const pad2 = (n: number | string): string => String(n).padStart(2, '0');

/** Tanggal lokal ke teks YYYY-MM-DD. */
export const iso = (d: Date): string => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

export const sum = <T>(a: T[], f: (x: T) => number): number => a.reduce((t, x) => t + f(x), 0);

/** Teks tanggal 'YYYY-MM-DD' (dari database) -> offset bulan terhadap bulan berjalan. */
export function monthOffset(dateStr: string, now: Date): number {
  const m = /^(\d{4})-(\d{2})/.exec(dateStr);
  if (!m) return NaN;
  return (+m[1] - now.getFullYear()) * 12 + (+m[2] - 1 - now.getMonth());
}

/** Label bulan, mis. "Des 2026" (offset 0 = bulan berjalan). */
export function monthLabel(o: number, now: Date, lang: Lang = 'id'): string {
  const d = new Date(now.getFullYear(), now.getMonth() + o, 1);
  return (lang === 'en' ? MONTHS_EN : MONTHS_ID)[d.getMonth()] + ' ' + d.getFullYear();
}

/** Teks rentang periode, mis. "Des 2026 - Feb 2027". */
export function periodLabel(os: number[], now: Date, lang: Lang = 'id'): string {
  if (!os.length) return '-';
  if (os.length > 1) return monthLabel(os[0], now, lang) + ' - ' + monthLabel(os[os.length - 1], now, lang);
  return monthLabel(os[0], now, lang);
}

/** Tanggal untuk tampilan, mis. "5 Des 2026". null = lebih dari 6 bulan. */
export function formatDate(d: Date | null, lang: Lang = 'id'): string {
  if (!d) return lang === 'en' ? '> 6 months' : '> 6 bulan';
  return d.getDate() + ' ' + (lang === 'en' ? MONTHS_EN : MONTHS_ID)[d.getMonth()] + ' ' + d.getFullYear();
}

/** 'YYYY-MM-DD' dari database -> "5 Des 2026"; kosong -> "-". */
export function formatIsoDate(s: string | null | undefined, lang: Lang = 'id'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? formatDate(new Date(+m[1], +m[2] - 1, +m[3]), lang) : s || '-';
}
