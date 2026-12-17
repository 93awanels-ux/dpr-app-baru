import { iso } from './dates';
import type { DprData, Period } from './types';

/**
 * Periode Monitoring Stok dan Pemerataan Stok (mper di prototipe).
 * Bawaan: bulan berjalan. Hanya bulan yang tercakup PENUH oleh rentang tanggal yang ikut dihitung.
 * Jika tidak ada bulan penuh, hasilnya os=[0] dan `err` terisi.
 */
export function forecastPeriod(data: DprData, now: Date, from?: string, to?: string): Period {
  const CY = now.getFullYear();
  const CM = now.getMonth();
  const f = from || iso(new Date(CY, CM, 1));
  const t = to || iso(new Date(CY, CM + 1, 0));
  const offs = [...new Set(data.fc.map((x) => x.o))];
  const os: number[] = [];
  if (f <= t && offs.length) {
    for (let o = Math.min(...offs); o <= Math.max(...offs); o++) {
      const ms = iso(new Date(CY, CM + o, 1));
      const me = iso(new Date(CY, CM + o + 1, 0));
      if (f <= ms && t >= me) os.push(o);
    }
  }
  const err =
    f > t
      ? 'Tanggal mulai harus sebelum tanggal akhir.'
      : os.length
        ? ''
        : 'Tidak ada bulan penuh dengan data forecast di rentang ini. Atur rentang dari tanggal 1 sampai akhir bulan.';
  return { f, t, os: os.length ? os : [0], err };
}

/**
 * Periode Forecast Deviasi (perOs di prototipe).
 * Bawaan: 6 bulan lalu sampai akhir bulan lalu. Bulan berjalan ikut bila tanggal akhir sudah mencapai hari ini.
 */
export function deviationPeriod(data: DprData, now: Date, from?: string, to?: string): Period & { fut: boolean } {
  const CY = now.getFullYear();
  const CM = now.getMonth();
  const f = from || iso(new Date(CY, CM - 6, 1));
  const t = to || iso(new Date(CY, CM, 0));
  const td = iso(now);
  const fut = t > iso(new Date(CY, CM + 1, 0));
  if (f > t) return { f, t, os: [], err: 'Tanggal mulai harus sebelum tanggal akhir.', fut };
  const mn = Math.min(0, ...data.real.map((x) => x.o));
  const mx = Math.max(0, ...data.fc.map((x) => x.o));
  const os: number[] = [];
  for (let o = mn; o <= mx; o++) {
    const ms = iso(new Date(CY, CM + o, 1));
    const me = iso(new Date(CY, CM + o + 1, 0));
    if (f <= ms && t >= (o === 0 && td < me ? td : me)) os.push(o);
  }
  return {
    f,
    t,
    os,
    fut,
    err: os.length
      ? ''
      : 'Tidak ada bulan penuh dengan data di rentang ini. Data bersifat bulanan: atur rentang dari tanggal 1 sampai akhir bulan.',
  };
}
