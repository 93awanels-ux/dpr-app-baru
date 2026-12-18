// Tipe data untuk fungsi hitung DPR. Bentuknya mengikuti objek DATA di prototipe.

/** Kode site, atau 'all' untuk semua site. */
export type SiteFilter = string;

export type Lang = 'id' | 'en';

/** Kelompok material (Tahap 8). */
export type Grup = 'packaging' | 'support';
export const GRUPS: Grup[] = ['packaging', 'support'];
/** Pilihan tampilan: satu kelompok, atau 'all' (semua kelompok). */
export type GrupFilter = Grup | 'all';
export const GRUP_LABEL: Record<Grup, string> = {
  packaging: 'Packaging Material',
  support: 'Support Material',
};

export interface SiteInfo {
  code: string;
  name: string;
}

/** Satu baris stok terbaru per site + gudang + material. */
export interface StokRow {
  kode: string;
  nama: string;
  satuan: string;
  site: string;
  /** Kode gudang (dipakai sebagai kunci). */
  gudang: string;
  /** Nama gudang (ditampilkan ke pengguna). */
  gudangNama: string;
  stok: number;
  /** Kelompok material (Tahap 8). */
  grup?: Grup;
}

/** Forecast atau realisasi per bulan. `o` = offset bulan dari bulan berjalan (0 = bulan ini, -1 = bulan lalu). */
export interface QtyRow {
  kode: string;
  site: string;
  gudang: string;
  o: number;
  qty: number;
  /** Bagian pembuat forecast (hanya diisi pada forecast). */
  bagian?: string;
  /** Kelompok material (Tahap 8). */
  grup?: Grup;
}

export interface PrRow {
  kode: string;
  site: string;
  no_pr: string;
  qty_pr: number;
  delivery_pr: string;
  no_po: string;
  qty_po: number;
  delivery_po: string;
  vendor: string;
  purchaser: string;
  /** Kelompok material (Tahap 8). */
  grup?: Grup;
}

export interface DprData {
  stok: StokRow[];
  fc: QtyRow[];
  real: QtyRow[];
  pr: PrRow[];
  sites: SiteInfo[];
}

export const EMPTY_DATA: DprData = { stok: [], fc: [], real: [], pr: [], sites: [] };

export type PrStage = 'pr0' | 'pr1' | 'po0' | 'po1';

export interface PrAgg {
  no_pr: string;
  qty_pr: number;
  d_pr: string;
  no_po: string;
  qty_po: number;
  d_po: string;
  vendor: string;
  purchaser: string;
  st: PrStage;
}

export type StockLevel = 'aman' | 'waspada' | 'kritis';
export type ForecastStatus =
  | 'No Plan'
  | 'Excess Forecast'
  | 'Near Limit'
  | 'No Movement'
  | 'On Track'
  | 'Below Plan';

/** Satu baris Monitoring Stok (satu material, digabung per site atau semua site). */
export interface MonRow {
  k: string;
  site: SiteFilter;
  nama: string;
  uom: string;
  stok: number;
  safety: number;
  fb: number;
  fh: number;
  real: number;
  sisa: number;
  thr: number;
  /** Estimasi stok habis; null = lebih dari 6 bulan / tidak ada laju. */
  hab: Date | null;
  /** Estimasi menyentuh safety stock; 'below' = sudah di bawah safety. */
  hs: Date | 'below' | null;
  lv: StockLevel;
  sf: ForecastStatus;
  kurang: number;
  pw: PrAgg;
  aman: boolean;
}

export type BalanceStatus = 'Surplus' | 'Seimbang' | 'Defisit';

export interface BalanceRow {
  kode: string;
  nama: string;
  uom: string;
  site: string;
  gudang: string;
  gudangNama: string;
  stok: number;
  fb: number;
  re: number;
  sisa: number;
  /** Cakupan stok dalam bulan; null bila sisa forecast <= 0. */
  cover: number | null;
  ideal: number;
  /** Selisih = stok - stok ideal (dibulatkan). */
  d: number;
  status: BalanceStatus;
  saran: { aksi: 'terima' | 'kirim' | 'none'; qty: number };
}

export interface Period {
  f: string;
  t: string;
  os: number[];
  err: string;
}

export interface AccItem {
  k: string;
  nama: string;
  uom: string;
  fc: number[];
  re: number[];
  ac: (number | null)[];
}

export interface AccMonth {
  lbl: string;
  fc: number;
  re: number;
  has: boolean;
  acc: number;
}

export interface AccDetail {
  items: AccItem[];
  mon: AccMonth[];
  /** true bila bulan ke-i punya data realisasi. */
  cmp: boolean[];
}
