import { monthLabel, sum } from './dates';
import type { AccDetail, DprData, Lang } from './types';

/** Bagian bawaan bila gudang belum dipetakan. */
export const BAGIAN_UNKNOWN = 'Tidak diketahui';

/** Daftar bagian yang ada pada forecast (untuk dropdown), terurut. */
export function listBagian(data: DprData, site: string): string[] {
  return [
    ...new Set(
      data.fc.filter((x) => site === 'all' || x.site === site).map((x) => x.bagian || BAGIAN_UNKNOWN),
    ),
  ].sort();
}

/**
 * Akurasi forecast (accDetail di prototipe).
 * Akurasi per barang per bulan = max(0, 1 - |realisasi - forecast| / realisasi); kosong bila realisasi 0.
 * Untuk bulan berjalan, forecast dihitung proporsional terhadap tanggal hari ini.
 * @param os offset bulan; bawaan 6 bulan terakhir [-6..-1]
 * @param lang bahasa label bulan (id/en)
 */
export function accDetail(
  data: DprData,
  site: string,
  bagian: string,
  now: Date,
  os: number[] = [-6, -5, -4, -3, -2, -1],
  lang: Lang = 'id',
): AccDetail {
  const CY = now.getFullYear();
  const CM = now.getMonth();
  const F = data.fc.filter(
    (x) => (site === 'all' || x.site === site) && (bagian === 'all' || (x.bagian || BAGIAN_UNKNOWN) === bagian),
  );
  const ks = new Set(F.map((x) => x.kode + '|' + x.site + '|' + x.gudang));
  const R = data.real.filter((x) => ks.has(x.kode + '|' + x.site + '|' + x.gudang));
  const keys = [...new Set(F.map((x) => x.kode))];
  const nm = (k: string) => data.stok.find((x) => x.kode === k)?.nama || k;
  const um = (k: string) => data.stok.find((x) => x.kode === k)?.satuan || 'PCS';

  const items = keys.map((k) => {
    const fc: number[] = [];
    const re: number[] = [];
    const ac: (number | null)[] = [];
    os.forEach((o) => {
      const pr = o === 0 ? now.getDate() / new Date(CY, CM + 1, 0).getDate() : 1;
      const f = Math.round(sum(F.filter((x) => x.kode === k && x.o === o), (x) => x.qty) * pr);
      const r = sum(R.filter((x) => x.kode === k && x.o === o), (x) => x.qty);
      fc.push(f);
      re.push(r);
      ac.push(r ? Math.max(0, 1 - Math.abs(r - f) / r) : null);
    });
    return { k, nama: nm(k), uom: um(k), fc, re, ac };
  });

  const mon = os.map((o, i) => {
    const a = items.map((x) => x.ac[i]).filter((v): v is number => v !== null);
    return {
      lbl: monthLabel(o, now, lang).slice(0, 3),
      fc: sum(items, (x) => x.fc[i]),
      re: sum(items, (x) => x.re[i]),
      has: a.length > 0,
      acc: a.length ? sum(a, (v) => v) / a.length : 0,
    };
  });

  return { items, mon, cmp: os.map((o) => data.real.some((x) => x.o === o)) };
}
