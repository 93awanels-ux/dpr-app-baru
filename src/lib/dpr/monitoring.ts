import { sum } from './dates';
import type { DprData, ForecastStatus, MonRow, PrAgg, PrRow, StockLevel } from './types';

/** Label tahap PR/PO (STG di prototipe): [kode, Indonesia, Inggris]. */
export const STAGES: ReadonlyArray<readonly [string, string, string]> = [
  ['pr0', 'PR belum terbit', 'PR not yet issued'],
  ['pr1', 'PR terbit & belum PO', 'PR issued & PO not yet issued'],
  ['po0', 'Belum PO', 'PO not yet issued'],
  ['po1', 'PO terbit / menunggu barang', 'PO issued / awaiting goods'],
];

const uniq = (a: string[]): string[] => [...new Set(a.filter(Boolean))];

/** Gabungan data PR/PO satu material (prAgg di prototipe). */
export function prAgg(pr: PrRow[], kode: string, site: string): PrAgg {
  const R = pr.filter((x) => x.kode === kode && (site === 'all' || x.site === site));
  const join = (a: string[]) => uniq(a).join(', ');
  const min = (a: string[]) => uniq(a).sort()[0] || '';
  const p = {
    no_pr: join(R.map((x) => x.no_pr)),
    qty_pr: sum(R, (x) => +x.qty_pr || 0),
    d_pr: min(R.map((x) => x.delivery_pr)),
    no_po: join(R.map((x) => x.no_po)),
    qty_po: sum(R, (x) => +x.qty_po || 0),
    d_po: min(R.map((x) => x.delivery_po)),
    vendor: join(R.map((x) => x.vendor)),
    purchaser: join(R.map((x) => x.purchaser)),
  };
  return { ...p, st: p.no_po ? 'po1' : p.no_pr ? 'pr1' : 'pr0' };
}

/** Satu baris pengadaan untuk tampilan ringkas: PO bila sudah terbit, selain itu PR. */
export interface PrLine {
  kind: 'po' | 'pr';
  site: string;
  no: string;
  qty: number;
  vendor: string;
  purchaser: string;
}

/**
 * Daftar PO/PR satu material untuk kartu "Barang paling mendesak".
 * Sumber dan penyaringannya sama dengan prAgg() di Monitoring Stok (material + site yang dipilih; semua site bila 'all').
 * Baris yang sudah punya nomor PO tampil sebagai PO (jumlah PO + vendor);
 * baris yang baru punya PR tampil sebagai PR (jumlah PR, belum ada vendor). PO ditaruh lebih dulu.
 */
export function prLines(pr: PrRow[], kode: string, site: string): PrLine[] {
  const R = pr.filter((x) => x.kode === kode && (site === 'all' || x.site === site));
  const lines: PrLine[] = [];
  for (const x of R) {
    if (x.no_po) lines.push({ kind: 'po', site: x.site, no: x.no_po, qty: +x.qty_po || 0, vendor: x.vendor || '', purchaser: x.purchaser || '' });
    else if (x.no_pr) lines.push({ kind: 'pr', site: x.site, no: x.no_pr, qty: +x.qty_pr || 0, vendor: '', purchaser: x.purchaser || '' });
  }
  return lines.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'po' ? -1 : 1));
}

/**
 * Hitung Monitoring Stok (calc di prototipe).
 * @param os offset bulan periode forecast (hasil forecastPeriod().os)
 * @param now waktu sekarang (dioper agar fungsi tetap murni dan bisa diuji)
 */
export function calcMonitoring(data: DprData, site: string, os: number[], now: Date): MonRow[] {
  const CY = now.getFullYear();
  const CM = now.getMonth();
  const st = new Date(CY, CM + os[0], 1);
  const en = new Date(CY, CM + os[os.length - 1] + 1, 0);
  const tot = Math.round((en.getTime() - st.getTime()) / 864e5) + 1;
  const el = Math.max(
    0,
    Math.min(Math.round((new Date(CY, CM, now.getDate()).getTime() - st.getTime()) / 864e5) + 1, tot),
  );
  const nm = os.length;
  const rows = data.stok.filter((x) => site === 'all' || x.site === site);

  return [...new Set(rows.map((x) => x.kode))].map((k) => {
    const sel = (x: { kode: string; site: string }) => x.kode === k && (site === 'all' || x.site === site);
    const S = rows.filter((x) => x.kode === k);
    const stok = sum(S, (x) => x.stok);
    const fb = sum(data.fc.filter((x) => sel(x) && os.includes(x.o)), (x) => x.qty);
    const real = sum(data.real.filter((x) => sel(x) && os.includes(x.o)), (x) => x.qty);

    const fh = fb / tot;
    const sisa = fb - real;
    const safety = fb / nm / 2;
    const thr = safety + Math.max(0, sisa);
    const rate = Math.max(fh, el > 0 ? real / el : 0);
    const at = (d: number): Date | null => (rate > 0 ? new Date(now.getTime() + (d / rate) * 864e5) : null);
    const hab = at(stok);
    const hs: Date | 'below' | null = stok <= safety ? 'below' : at(stok - safety);

    const lv: StockLevel = stok > thr * 1.05 ? 'aman' : stok >= thr * 0.95 ? 'waspada' : 'kritis';
    const sf: ForecastStatus = !fb
      ? 'No Plan'
      : real > fb
        ? 'Excess Forecast'
        : real >= 0.9 * fb
          ? 'Near Limit'
          : !real
            ? 'No Movement'
            : real >= (0.8 * fb * el) / tot
              ? 'On Track'
              : 'Below Plan';

    return {
      k,
      site,
      nama: S[0].nama,
      uom: S[0].satuan || 'PCS',
      stok,
      safety,
      fb,
      fh,
      real,
      sisa,
      thr,
      hab,
      hs,
      lv,
      sf,
      kurang: Math.max(0, thr - stok),
      pw: prAgg(data.pr, k, site),
      aman: lv === 'aman',
    };
  });
}

/** Hitung jumlah per status stok (untuk donat dan kartu ringkasan Dashboard). */
export function countLevels(rows: MonRow[]): { aman: number; waspada: number; kritis: number } {
  return {
    aman: rows.filter((x) => x.lv === 'aman').length,
    waspada: rows.filter((x) => x.lv === 'waspada').length,
    kritis: rows.filter((x) => x.lv === 'kritis').length,
  };
}

/** Lima barang paling mendesak: estimasi habis paling dekat (urgent di prototipe). */
export function mostUrgent(rows: MonRow[], n = 5): MonRow[] {
  return [...rows]
    .sort((a, b) => (a.hab ? +a.hab : 9e15) - (b.hab ? +b.hab : 9e15))
    .slice(0, n);
}
