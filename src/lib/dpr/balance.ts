import { sum } from './dates';
import type { BalanceRow, DprData } from './types';

/**
 * Pemerataan Stok antar gudang (tab "Pemerataan stok" di prototipe).
 * Stok ideal gudang = sisa forecast (forecast - realisasi) pada periode, minimal 0.
 * Saran "Kirim" hanya muncul bila ada gudang defisit untuk material yang sama di site yang sama.
 */
export function calcBalance(data: DprData, site: string, os: number[]): BalanceRow[] {
  const out: BalanceRow[] = [];
  const keys = [...new Set(data.stok.filter((x) => site === 'all' || x.site === site).map((x) => x.kode + '|' + x.site))];

  keys.forEach((key) => {
    const [k, sg] = key.split('|');
    const S = data.stok.filter((x) => x.kode === k && x.site === sg);
    const L = S.map((x) => {
      const sel = (f: { kode: string; site: string; gudang: string; o: number }) =>
        f.kode === k && f.site === sg && f.gudang === x.gudang && os.includes(f.o);
      const fb = sum(data.fc.filter(sel), (f) => f.qty);
      const re = sum(data.real.filter(sel), (f) => f.qty);
      const sisa = fb - re;
      const ideal = Math.max(0, sisa);
      return { x, fb, re, sisa, ideal, d: Math.round(x.stok - ideal) };
    });
    const hasDef = L.some((o) => o.d < 0);

    L.forEach((o) => {
      const status = o.d > 0 ? 'Surplus' : o.d < 0 ? 'Defisit' : 'Seimbang';
      const saran: BalanceRow['saran'] =
        o.d < 0
          ? { aksi: 'terima', qty: -o.d }
          : o.d > 0 && hasDef
            ? { aksi: 'kirim', qty: o.d }
            : { aksi: 'none', qty: 0 };
      out.push({
        kode: k,
        nama: o.x.nama,
        uom: o.x.satuan || 'PCS',
        site: sg,
        gudang: o.x.gudang,
        gudangNama: o.x.gudangNama,
        stok: o.x.stok,
        fb: o.fb,
        re: o.re,
        sisa: o.sisa,
        cover: o.sisa > 0 ? +(o.x.stok / o.sisa).toFixed(2) : null,
        ideal: o.ideal,
        d: o.d,
        status,
        saran,
      });
    });
  });
  return out;
}
