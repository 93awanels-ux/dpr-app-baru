// src/pages/MonitoringStok.tsx
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Package, Warehouse, ChartNoAxesCombined, Upload,
  ChevronDown, LogOut, Sun, Moon
} from 'lucide-react';

/* ───────────────────────── Konstanta & util ───────────────────────── */

const BI = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const NOW = new Date();
const CY = NOW.getFullYear();
const CM = NOW.getMonth();

const PR_TABLE = 'procurement';

const fmt = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmt1 = (n: number) => (+n).toLocaleString('id-ID', { maximumFractionDigits: 1 });
const pad2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0);
const mlabel = (o: number) => {
  const d = new Date(CY, CM + o, 1);
  return BI[d.getMonth()] + ' ' + d.getFullYear();
};
const plab = (os: number[]) =>
  !os.length ? '-' : os.length > 1 ? mlabel(os[0]) + ' - ' + mlabel(os[os.length - 1]) : mlabel(os[0]);
const dfmt = (d: Date | null) => (d ? d.getDate() + ' ' + BI[d.getMonth()] + ' ' + d.getFullYear() : '> 6 bulan');
const dstr = (s?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  return m ? dfmt(new Date(+m[1], +m[2] - 1, +m[3])) : s || '-';
};
const dOnly = (d: Date | null) => (d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null);
const isoD = (s?: string): Date | string =>
  /^\d{4}-\d{2}-\d{2}/.test(s || '') ? new Date(+s!.slice(0, 4), +s!.slice(5, 7) - 1, +s!.slice(8, 10)) : s || '';
const slug = (s: string) => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const stamp = (u: Date) =>
  u.getDate() + ' ' + BI[u.getMonth()] + ' ' + u.getFullYear() + ', ' + pad2(u.getHours()) + ':' + pad2(u.getMinutes());

/* ───────────────────────── Kamus Terjemahan ───────────────────────── */

const TXT = {
  id: {
    title: 'Monitoring Stok',
    site: 'Site',
    allSites: 'Semua site',
    searchPlaceholder: 'Cari material, No. PR, No. PO, vendor…',
    condition: 'Semua kondisi',
    period: 'Rentang periode forecast',
    export: 'Unduh Excel',
    th: ['Material', 'Deskripsi Material', 'Satuan', 'Stok Saat Ini', 'Safety Stok', 'Forecast', 'Forecast (Hari)', 'Realisasi', 'Sisa Forecast', 'Estimasi Habis', 'Estimasi Safety', 'No. PR', 'Qty PR', 'Tgl Kedatangan PR', 'No. PO', 'Qty PO', 'Tgl Kedatangan PO', 'Vendor', 'Purchaser', 'Kondisi Stok', 'Status Forecast'],
    aman: 'Aman', waspada: 'Waspada', kritis: 'Kritis',
    noData: 'Tidak ada data yang cocok.', loading: 'Memuat data…',
    updated: 'Data diperbarui',
  },
  en: {
    title: 'Stock Monitoring',
    site: 'Site',
    allSites: 'All sites',
    searchPlaceholder: 'Search material, PR No., PO No., vendor…',
    condition: 'All conditions',
    period: 'Forecast period range',
    export: 'Export Excel',
    th: ['Material', 'Material Description', 'UoM', 'Current Stock', 'Safety Stock', 'Forecast', 'Forecast (Daily)', 'Actual', 'Remaining Forecast', 'Est. Stock-out', 'Est. Safety', 'PR No.', 'PR Qty', 'PR Delivery', 'PO No.', 'PO Qty', 'PO Delivery', 'Vendor', 'Purchaser', 'Stock Condition', 'Forecast Status'],
    aman: 'Safe', waspada: 'Caution', kritis: 'Critical',
    noData: 'No matching data.', loading: 'Loading data…',
    updated: 'Data updated',
  }
} as const;

type Lang = 'id' | 'en';

/* ───────────────────────── Tipe ───────────────────────── */

type Level = 'aman' | 'waspada' | 'kritis';
interface StokRow { kode: string; nama: string; site: string; gudang: string; satuan: string; stok: number }
interface PlanRow { kode: string; site: string; gudang: string; o: number; qty: number }
interface PrRow {
  kode: string; site: string; no_pr?: string; qty_pr?: number; delivery_pr?: string;
  no_po?: string; qty_po?: number; delivery_po?: string; vendor?: string; purchaser?: string;
}
interface DataSet { stok: StokRow[]; fc: PlanRow[]; real: PlanRow[]; pr: PrRow[] }
interface PrAgg {
  no_pr: string; qty_pr: number; d_pr: string; no_po: string; qty_po: number; d_po: string; vendor: string; purchaser: string;
}
interface CalcRow {
  k: string; site: string; nama: string; uom: string; stok: number; safety: number; fb: number; fh: number;
  real: number; sisa: number; thr: number; hab: Date | null; hs: 'below' | Date | null; lv: Level; sf: string;
  kurang: number; pw: PrAgg;
}
type Row = Record<string, unknown>;

/* ───────────────────────── Data dummy (fallback) ───────────────────────── */

const SITES = ['Terbanggi', 'Way Kambas', 'PIR1', 'PIR4', 'PIR6', 'PIR7'];
const SG: Record<string, string[]> = {
  Terbanggi: ['Gudang Utama', 'Gudang Spare Part', 'Gudang Umum', 'Gudang Lainnya'],
  'Way Kambas': ['Gudang Way Kambas'],
  PIR1: ['Gudang PIR1'],
  PIR4: ['Gudang PIR4 Utama', 'Gudang PIR4 Spare Part'],
  PIR6: ['Gudang PIR6'],
  PIR7: ['Gudang PIR7'],
};
const ITEMS: [string, string, number, number][] = [
  ['BRG-001', 'Oli Mesin 1L', 900, 2.6], ['BRG-002', 'Filter Udara', 400, 0.8], ['BRG-003', 'Kampas Rem', 600, 0.7],
  ['BRG-004', 'Aki 45Ah', 250, 0.6], ['BRG-005', 'Busi Iridium', 800, 3.1], ['BRG-006', 'V-Belt', 300, 1.2],
  ['BRG-007', 'Lampu LED', 500, 0.7], ['BRG-008', 'Wiper Blade', 350, 2.1],
];
const rnd = (i: number) => { const x = Math.sin(i * 9301 + 49297) * 233280; return x - Math.floor(x); };

function sample(): DataSet {
  const D: DataSet = { stok: [], fc: [], real: [], pr: [] };
  const SS = [0.3, 0.2, 0.12, 0.15, 0.12, 0.11];
  const SGS: Record<string, number[]> = {
    Terbanggi: [0.35, 0.25, 0.2, 0.2], 'Way Kambas': [1], PIR1: [1], PIR4: [0.5, 0.5], PIR6: [1], PIR7: [1],
  };
  let s = 1; let cnt = 0;
  const UOM = ['L', 'PCS', 'SET', 'PCS', 'PCS', 'PCS', 'PCS', 'PCS'];
  const RT = [3, 0.7, 1.2, 0.45, 2.4, 1.5, 1, 1.9];
  const SF = [1, 0.9, 1.35, 0.75, 1.1, 0.85];
  const RM = [0.82, 0.98, 1.1, 0.5, 0, 0.78, 0.85, 0.85];
  const VEN = ['PT Sumber Makmur', 'CV Karya Abadi', 'PT Mitra Logistik'];
  const PUR = ['Rina', 'Dimas', 'Sari'];

  ITEMS.forEach(([k, n, base], i) => SITES.forEach((sg, a) => {
    const gs = SG[sg]; const sh = SGS[sg];
    gs.forEach((g, j) => {
      const dem = base * SS[a] * sh[j];
      for (let o = -6; o <= 5; o++) {
        const f = Math.round(dem * (1 + 0.12 * Math.sin(o / 2 + i + a)));
        D.fc.push({ kode: k, site: sg, gudang: g, o, qty: f });
        if (o <= 0) {
          const r = f * (0.8 + 0.4 * rnd(s++));
          D.real.push({ kode: k, site: sg, gudang: g, o, qty: Math.round(o === 0 ? f * RM[(i + a) % 8] : r) });
        }
      }
    });
    const f0 = sum(D.fc.filter((x) => x.kode === k && x.site === sg && x.o === 0), (x) => x.qty);
    const re0 = sum(D.real.filter((x) => x.kode === k && x.site === sg && x.o === 0), (x) => x.qty);
    const thr = f0 / 2 + Math.max(0, f0 - re0);
    const w = gs.map((_g, j) => sh[j] * [2.6, 0.25, 1.4, 0.6][(i + j) % 4]);
    const tw = sum(w, (x) => x);
    const ratio = RT[i] * SF[a];
    gs.forEach((g, j) => D.stok.push({ kode: k, nama: n, site: sg, gudang: g, satuan: UOM[i], stok: Math.round((ratio * thr * w[j]) / tw) }));
    if (i === 7 && a === 4) {
      const sel = (x: PlanRow) => x.kode === k && x.site === sg && x.gudang === gs[0] && x.o === 0;
      D.stok[D.stok.length - 1].stok = Math.max(0, sum(D.fc.filter(sel), (x) => x.qty) - sum(D.real.filter(sel), (x) => x.qty));
    }
    if (ratio < 1.05) {
      const c = i % 3;
      if (c) {
        cnt++;
        const q = Math.round(thr / 10) * 10 || 100;
        const r: PrRow = { kode: k, site: sg, no_pr: 'PR-2611-' + String(200 + cnt).padStart(4, '0'), qty_pr: q, delivery_pr: '2026-12-0' + (1 + (cnt % 8)) };
        if (c === 2) Object.assign(r, { no_po: 'PO-2611-' + String(40 + cnt).padStart(4, '0'), qty_po: q, delivery_po: '2026-12-0' + (2 + (cnt % 7)), vendor: VEN[cnt % 3], purchaser: PUR[cnt % 3] });
        D.pr.push(r);
      }
    }
  }));
  return D;
}

/* ───────────────────────── Supabase ───────────────────────── */

const s = (v: unknown) => (v == null ? '' : String(v).trim());
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const pick = (r: Row, keys: string[]) => { for (const k of keys) if (r[k] != null && r[k] !== '') return r[k]; return undefined; };
const PERIOD_KEYS = ['month', 'period', 'period_month', 'forecast_month', 'actual_month', 'period_date', 'date'];
const periodOffset = (v: unknown): number | null => {
  const m = /^(\d{4})-(\d{1,2})/.exec(s(v));
  return m ? (+m[1] - CY) * 12 + (+m[2] - 1 - CM) : null;
};

async function fetchAll(table: string, order: string[]): Promise<Row[]> {
  const out: Row[] = []; const size = 1000;
  for (let from = 0; ; from += size) {
    let q = supabase.from(table).select('*');
    order.forEach((c) => (q = q.order(c, { ascending: true })));
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw error;
    if (!data || !data.length) break;
    out.push(...(data as Row[]));
    if (data.length < size) break;
  }
  return out;
}

async function loadFromSupabase(): Promise<DataSet | null> {
  const [stockRows, fcRows, actRows, matRows, prRows] = await Promise.all([
    fetchAll('stock_snapshots', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('forecasts', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('actuals', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('materials', ['code']),
    PR_TABLE ? fetchAll(PR_TABLE, ['material_code', 'site_code']) : Promise.resolve<Row[]>([]),
  ]);
  if (!stockRows.length) return null;

  const mat = new Map<string, { nama: string; satuan: string }>();
  matRows.forEach((m) => {
    const code = s(m.code);
    if (code) mat.set(code, { nama: s(pick(m, ['description', 'material_description', 'name', 'nama'])) || code, satuan: s(pick(m, ['uom', 'unit', 'satuan'])) || 'PCS' });
  });

  let snap = stockRows;
  const sk = ['snapshot_date', 'snapshot_at'].find((k) => stockRows.some((r) => r[k] != null));
  if (sk) {
    const mx = stockRows.reduce((m, r) => (s(r[sk]) > m ? s(r[sk]) : m), '');
    snap = stockRows.filter((r) => s(r[sk]) === mx);
  }

  const stok: StokRow[] = snap.map((r) => {
    const code = s(r.material_code);
    const m = mat.get(code);
    return { kode: code, nama: m?.nama ?? code, site: s(r.site_code), gudang: s(r.warehouse_code), satuan: m?.satuan ?? 'PCS', stok: n(r.qty) };
  }).filter((x) => x.kode && x.site);

  const toPlan = (rows: Row[]): PlanRow[] => rows.flatMap((r) => {
    const o = periodOffset(pick(r, PERIOD_KEYS));
    const kode = s(r.material_code); const site = s(r.site_code);
    return o === null || !kode || !site ? [] : [{ kode, site, gudang: s(r.warehouse_code), o, qty: n(r.qty) }];
  });

  const pr: PrRow[] = prRows.map((r) => ({
    kode: s(r.material_code), site: s(r.site_code), no_pr: s(r.no_pr), qty_pr: n(r.qty_pr), delivery_pr: s(r.delivery_pr),
    no_po: s(r.no_po), qty_po: n(r.qty_po), delivery_po: s(r.delivery_po), vendor: s(r.vendor), purchaser: s(r.purchaser),
  }));

  return { stok, fc: toPlan(fcRows), real: toPlan(actRows), pr };
}

/* ───────────────────────── Logika perhitungan ───────────────────────── */

function prAgg(data: DataSet, k: string, site: string): PrAgg {
  const R = data.pr.filter((x) => x.kode === k && (site === 'all' || x.site === site));
  const u = (a: (string | undefined)[]) => [...new Set(a.filter(Boolean) as string[])];
  const j = (a: (string | undefined)[]) => u(a).join(', ');
  const mn = (a: (string | undefined)[]) => u(a).sort()[0] || '';
  return {
    no_pr: j(R.map((x) => x.no_pr)), qty_pr: sum(R, (x) => +(x.qty_pr || 0)), d_pr: mn(R.map((x) => x.delivery_pr)),
    no_po: j(R.map((x) => x.no_po)), qty_po: sum(R, (x) => +(x.qty_po || 0)), d_po: mn(R.map((x) => x.delivery_po)),
    vendor: j(R.map((x) => x.vendor)), purchaser: j(R.map((x) => x.purchaser)),
  };
}

function mper(data: DataSet, MPF: string, MPT: string) {
  const f = MPF || iso(new Date(CY, CM, 1));
  const t = MPT || iso(new Date(CY, CM + 1, 0));
  const offs = [...new Set(data.fc.map((x) => x.o))];
  const os: number[] = [];
  if (f <= t) for (let o = Math.min(...offs); o <= Math.max(...offs); o++) {
    const ms = iso(new Date(CY, CM + o, 1));
    const me = iso(new Date(CY, CM + o + 1, 0));
    if (f <= ms && t >= me) os.push(o);
  }
  const err = f > t ? 'Tanggal mulai harus sebelum tanggal akhir.' : os.length ? '' : 'Tidak ada bulan penuh dengan data forecast di rentang ini. Atur rentang dari tanggal 1 sampai akhir bulan.';
  return { f, t, os: os.length ? os : [0], err };
}

function calc(data: DataSet, site: string, os: number[]): CalcRow[] {
  const st = new Date(CY, CM + os[0], 1);
  const en = new Date(CY, CM + os[os.length - 1] + 1, 0);
  const tot = Math.round((en.getTime() - st.getTime()) / 864e5) + 1;
  const el = Math.max(0, Math.min(Math.round((new Date(CY, CM, NOW.getDate()).getTime() - st.getTime()) / 864e5) + 1, tot));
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
    const at = (d: number) => (rate > 0 ? new Date(NOW.getTime() + (d / rate) * 864e5) : null);
    const hab = at(stok);
    const hs = stok <= safety ? ('below' as const) : at(stok - safety);
    const lv: Level = stok > thr * 1.05 ? 'aman' : stok >= thr * 0.95 ? 'waspada' : 'kritis';
    const sf = !fb ? 'No Plan' : real > fb ? 'Excess Forecast' : real >= 0.9 * fb ? 'Near Limit' : !real ? 'No Movement' : real >= (0.8 * fb * el) / tot ? 'On Track' : 'Below Plan';
    return {
      k, site, nama: S[0].nama, uom: S[0].satuan || 'PCS', stok, safety, fb, fh, real, sisa, thr, hab, hs, lv, sf,
      kurang: Math.max(0, thr - stok), pw: prAgg(data, k, site),
    };
  });
}

const SK: ((x: CalcRow) => string | number)[] = [
  (x) => x.k, (x) => x.nama, (x) => x.uom, (x) => x.stok, (x) => x.safety, (x) => x.fb, (x) => x.fh, (x) => x.real, (x) => x.sisa,
  (x) => (x.hab ? x.hab.getTime() : 9e15),
  (x) => (x.hs === 'below' ? -1 : x.hs ? x.hs.getTime() : 9e15),
  (x) => x.pw.no_pr, (x) => x.pw.qty_pr, (x) => x.pw.d_pr || '~', (x) => x.pw.no_po, (x) => x.pw.qty_po, (x) => x.pw.d_po || '~',
  (x) => x.pw.vendor, (x) => x.pw.purchaser, (x) => (x.lv === 'kritis' ? 0 : x.lv === 'waspada' ? 1 : 2), (x) => x.sf,
];
const cmp = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a) > String(b) ? 1 : String(a) < String(b) ? -1 : 0;

const SFC: Record<string, string> = {
  'No Plan': 'mut', 'Excess Forecast': 'bad', 'Near Limit': 'warn', 'No Movement': 'mut', 'On Track': 'ok', 'Below Plan': 'inf',
};
const LV_CLS: Record<Level, string> = { aman: 'ok', waspada: 'warn', kritis: 'bad' };
const LV_TXT: Record<Level, string> = { aman: 'Aman', waspada: 'Waspada', kritis: 'Kritis' };
const dayCls = (d: number) => (d <= 7 ? 'bad' : d <= 14 ? 'warn' : 'ok');
const Tag = ({ c, children }: { c: string; children: ReactNode }) => <span className={`tag ${c}`}>{children}</span>;

const INFO = [
  'Pilih Site untuk membagi area: Semua site menampilkan data gabungan seluruh site, sedangkan satu site hanya menampilkan data site tersebut. Setiap baris adalah satu material (gabungan seluruh gudang atau storage location pada site yang dipilih), dan Kondisi Stok dihitung dari angka gabungan itu.',
  'Rentang periode forecast menentukan bulan yang dihitung pada kolom Forecast dan Realisasi. Hanya bulan yang tercakup penuh oleh rentang tanggal yang dihitung (misalnya 01 November 2026 s.d 31 Desember 2026 untuk Nov 2026 - Des 2026), dan angkanya diakumulasi. Dashboard ikut menyesuaikan.',
  'Safety Stok = Forecast per bulan dibagi 2 (jika periode lebih dari 1 bulan, memakai rata-rata Forecast per bulan). Forecast (Hari) = total Forecast periode dibagi jumlah hari dalam periode.',
  'Sisa Forecast = Forecast periode dikurangi Realisasi periode.',
  'Laju pemakaian per hari = nilai yang lebih besar antara Forecast (Hari) dan rata-rata Realisasi per hari sejak awal periode sampai hari ini.',
  'Estimasi Habis = tanggal hari ini + (Stok Saat Ini dibagi laju pemakaian per hari). Estimasi Safety = tanggal hari ini + ((Stok Saat Ini dikurangi Safety Stok) dibagi laju pemakaian per hari), atau Sudah di bawah jika stok sudah di bawah Safety Stok. Tgl Kedatangan PR dan PO hanya informasi dan tidak dipakai dalam perhitungan.',
  'Kondisi Stok: Aman jika Stok Saat Ini di atas Safety Stok + Sisa Forecast, Waspada jika sama (selisih maksimal 5%), Kritis jika di bawahnya.',
  'Status Forecast: No Plan (tidak ada forecast), Excess Forecast (Realisasi melebihi forecast), Near Limit (Realisasi sudah 90% atau lebih dari forecast), No Movement (belum ada realisasi), On Track (laju realisasi minimal 80% dari rencana sampai hari ini), Below Plan (laju realisasi di bawah itu).',
  'Kolom No. PR sampai Purchaser diisi dari Data pengadaan. Data di sheet ini menjadi sumber Dashboard.',
  'Warna Estimasi Habis dan Estimasi Safety: merah jika 7 hari atau kurang, kuning jika 8 sampai 14 hari, hijau jika lebih dari 14 hari.',
];

/* ───────────────────────── CSS (Scoped) ───────────────────────── */

const CSS = `
.dpr-mon{--bg:#F3F4F6;--card:#fff;--ink:#2F3640;--mute:#6B7280;--line:#E5E7EB;--bd:#D5DAE1;--brand:#4A628A;--brand-d:#3E5377;--onb:#fff;--sel:#EAEEF5;--hov:#F8F9FA;--thead:#F1F3F5;
--ok:#0F5132;--okb:#D1E7DD;--warn:#664D03;--warnb:#FFF3CD;--bad:#842029;--badb:#F8D7DA;--inf:#084298;--infb:#CFE2FF;--sh:0 4px 6px -1px rgba(0,0,0,.05);--r:12px;color-scheme:light;
background:var(--bg);color:var(--ink);font:400 14px/1.5 "IBM Plex Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased;padding:24px;min-width:0;min-height:100%}
:root[data-theme="dark"] .dpr-mon,.dark .dpr-mon{--bg:#1B2130;--card:#252C3B;--ink:#E6E9EF;--mute:#9AA4B5;--line:#343D50;--bd:#3E475C;--brand:#8FA8D4;--brand-d:#A5BADF;--onb:#1B2130;--sel:#2F3A52;--hov:#2B3447;--thead:#2D3649;
--ok:#A9DCC2;--okb:#1F3D31;--warn:#F1D98B;--warnb:#4A3F1B;--bad:#F1B0B6;--badb:#4A2328;--inf:#AFCBF5;--infb:#22385E;color-scheme:dark}
.dpr-mon *{box-sizing:border-box}
.dpr-mon h2{font-size:16px;margin:0 0 4px;font-weight:600;color:var(--ink)}
.dpr-mon .sub{color:var(--mute);margin:0 0 16px}
.dpr-mon button,.dpr-mon input,.dpr-mon select{font:inherit;color:var(--ink)}
.dpr-mon button{border:1px solid var(--bd);background:var(--card);padding:7px 14px;border-radius:8px;cursor:pointer;transition:background .15s,border-color .15s,box-shadow .15s}
.dpr-mon button:hover{border-color:var(--brand);background:var(--hov)}
.dpr-mon input[type=text],.dpr-mon input[type=date],.dpr-mon select{border:1px solid var(--bd);background:var(--card);padding:8px 10px;border-radius:8px;min-height:38px}
.dpr-mon :focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.dpr-mon .ttl{display:flex;align-items:center;gap:8px;margin:0 0 14px;text-transform:uppercase;letter-spacing:.4px}
.dpr-mon .info{position:relative;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border:1.5px solid var(--brand);border-radius:50%;color:var(--brand);font:italic 600 12px/1 Georgia,serif;cursor:help;flex:none;text-transform:none}
.dpr-mon .info i{font:inherit;pointer-events:none}
.dpr-mon .info:hover,.dpr-mon .info:focus{background:var(--brand);color:var(--onb);outline:none}
.dpr-mon .tip{display:none;position:absolute;left:0;top:28px;z-index:20;width:min(420px,80vw);max-height:60vh;overflow:auto;padding:10px 12px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.16);font:400 12.5px/1.5 "IBM Plex Sans",system-ui,sans-serif;font-style:normal;text-align:left;cursor:default;text-transform:none;letter-spacing:normal}
.dpr-mon .info:hover .tip,.dpr-mon .info:focus .tip{display:block}
.dpr-mon .note{margin:0 0 8px;font-size:12.5px;color:var(--warn);background:var(--warnb);padding:8px 12px;border-radius:8px}
.dpr-mon .sites{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;margin:0 0 12px}
.dpr-mon .sel{display:flex;flex-direction:column;font-size:12px;color:var(--mute);gap:4px}
.dpr-mon .dr{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dpr-mon .tbar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:12px}
.dpr-mon .sbar{display:flex;align-items:center;border:1px solid var(--bd);border-radius:8px;background:var(--card);overflow:hidden}
.dpr-mon .sbar svg{margin-left:10px;color:var(--mute);flex:none}
.dpr-mon .sbar input{border:0;background:transparent;width:250px;border-radius:0}
.dpr-mon .sbar select{border:0;border-left:1px solid var(--bd);border-radius:0;background:var(--thead)}
.dpr-mon .sbar input:focus-visible,.dpr-mon .sbar select:focus-visible{outline-offset:-2px}
.dpr-mon .exp{display:inline-flex;align-items:center;gap:6px;border-color:var(--brand);color:var(--brand);font-weight:500;margin-left:auto}
.dpr-mon .exp:hover{background:var(--sel)}
.dpr-mon .hint{display:none}
.dpr-mon .wrap{overflow-x:auto;border:1px solid var(--line);border-radius:var(--r);background:var(--card);box-shadow:var(--sh);scrollbar-color:#9AA9C4 var(--thead)}
.dpr-mon .wrap::-webkit-scrollbar{height:10px}.dpr-mon .wrap::-webkit-scrollbar-track{background:var(--thead)}.dpr-mon .wrap::-webkit-scrollbar-thumb{background:#9AA9C4;border-radius:8px}
.dpr-mon table{border-collapse:separate;border-spacing:0;width:100%;min-width:720px}
.dpr-mon th,.dpr-mon td{padding:11px 14px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
.dpr-mon th:first-child,.dpr-mon td:first-child{text-align:left}
.dpr-mon th{font-weight:600;font-size:12px;color:var(--mute);background:var(--thead)}
.dpr-mon tr:last-child td{border-bottom:0}
.dpr-mon tbody tr:hover td{background:var(--hov)}
.dpr-mon .sh{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;white-space:nowrap}
.dpr-mon .sh:hover{color:var(--brand);background:none}
.dpr-mon .tag{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;line-height:1.4}
.dpr-mon .tag.ok{color:var(--ok);background:var(--okb)}.dpr-mon .tag.warn,.dpr-mon .tag.yel{color:var(--warn);background:var(--warnb)}
.dpr-mon .tag.bad{color:var(--bad);background:var(--badb)}.dpr-mon .tag.inf{color:var(--inf);background:var(--infb)}.dpr-mon .tag.mut{color:var(--mute);background:var(--thead)}
.dpr-mon .mon td,.dpr-mon .mon th{text-align:left}
.dpr-mon .mon td:nth-child(n+4):nth-child(-n+9),.dpr-mon .mon th:nth-child(n+4):nth-child(-n+9),.dpr-mon .mon td:nth-child(13),.dpr-mon .mon th:nth-child(13),.dpr-mon .mon td:nth-child(16),.dpr-mon .mon th:nth-child(16){text-align:right}
.dpr-mon table.mon{min-width:2950px}
.dpr-mon .mon td:first-child,.dpr-mon .mon th:first-child{position:sticky;left:0;z-index:1;background:var(--card);font-weight:600}
.dpr-mon .mon th:first-child{background:var(--thead)}
.dpr-mon .mon tbody tr:hover td:first-child{background:var(--hov)}
@keyframes dprFadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.dpr-mon .tbar,.dpr-mon .wrap{animation:dprFadeUp .4s ease both}
@media(prefers-reduced-motion:reduce){.dpr-mon *{animation:none!important}}
@media(max-width:760px){
 .dpr-mon{padding:14px}
 .dpr-mon .hint{display:block;font-size:12px;color:var(--mute);margin:0 0 6px}
 .dpr-mon .tbar,.dpr-mon .sites{flex-direction:column;align-items:stretch}
 .dpr-mon .sbar{width:100%}.dpr-mon .sbar input{flex:1;width:auto;min-width:0}
 .dpr-mon .sbar input,.dpr-mon .sbar select,.dpr-mon .sel select,.dpr-mon input[type=date],.dpr-mon .exp{min-height:44px}
 .dpr-mon .dr input[type=date]{flex:1}
 .dpr-mon .tbar .exp{margin-left:0}.dpr-mon .exp{justify-content:center}
 .dpr-mon .ttl{font-size:15px}
 .dpr-mon .mon td:first-child{box-shadow:2px 0 0 var(--line)}
}`;

/* ───────────────────────── Komponen Layout ───────────────────────── */

const NAVIGATION = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
  { label: 'Monitoring Stok', icon: Package, path: '/monitoring-stok' },
  { label: 'Pemerataan Stok', icon: Warehouse, path: '/pemerataan-stok' },
  { label: 'Forecast Deviasi', icon: ChartNoAxesCombined, path: '/forecast-deviasi' },
  { label: 'Unggah Data', icon: Upload, path: '/unggah-data' },
];

function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [hovered, setHovered] = useState(false);

  return (
    <aside
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`fixed left-0 top-0 z-50 h-screen bg-[#4A628A] dark:bg-slate-800 text-white transition-all duration-300 ease-in-out ${
        hovered ? 'w-64' : 'w-[76px]'
      } flex flex-col shadow-xl`}
    >
      <div className="h-20 flex items-center justify-center border-b border-white/10 px-3 overflow-hidden">
        <img src="/ggf-logo.png" alt="Great Giant Foods" className={`object-contain transition-all duration-300 ${hovered ? 'w-48' : 'w-12'} brightness-0 invert`} />
      </div>
      <nav className="flex-1 py-6 px-3 space-y-2">
        {NAVIGATION.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              title={!hovered ? item.label : ''}
              className={`w-full flex items-center gap-4 rounded-xl px-3 py-3 transition-all ${
                active ? 'bg-white text-[#4A628A] shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon size={21} className="shrink-0" />
              <span className={`text-sm font-medium whitespace-nowrap transition-all duration-200 ${hovered ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
      <div className="p-3 border-t border-white/10">
        <button onClick={() => { supabase.auth.signOut(); navigate('/login'); }} title={!hovered ? 'Logout' : ''} className="w-full flex items-center gap-4 px-3 py-3 rounded-xl text-white/80 hover:bg-white/10 hover:text-white">
          <LogOut size={21} className="shrink-0" />
          <span className={`text-sm whitespace-nowrap transition-all ${hovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'}`}>Logout</span>
        </button>
      </div>
    </aside>
  );
}

function TopBar({ lang, setLang }: { lang: Lang, setLang: (l: Lang) => void }) {
  const [isDark, setIsDark] = useState(false);
  const toggleTheme = () => {
    setIsDark(!isDark);
    if (!isDark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  return (
    <header className="h-[76px] bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-6 lg:px-8 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#4A628A] flex items-center justify-center shrink-0">
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><rect x="7" y="16" width="4" height="9" rx="1.5" fill="#fff" /><rect x="14" y="10" width="4" height="15" rx="1.5" fill="#fff" /><rect x="21" y="6" width="4" height="19" rx="1.5" fill="#fff" /></svg>
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">DEMAND PLANNER REPORTING</h1>
          <p className="text-xs text-slate-400 dark:text-slate-400">Warehouse & Distribution - Dept.</p>
        </div>
      </div>
      <div className="flex items-center gap-3 md:gap-4">
        <div className="hidden lg:flex items-center gap-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md px-3 py-1.5 text-xs text-slate-500 dark:text-slate-300">
          {TXT[lang].updated}: {new Date().toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </div>
        <div className="relative">
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="appearance-none bg-transparent border border-slate-200 dark:border-slate-600 rounded-md py-1.5 pl-3 pr-8 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#4A628A] cursor-pointer">
            <option value="id">Bahasa Indonesia</option><option value="en">English</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500 dark:text-slate-400"><ChevronDown size={14} /></div>
        </div>
        <button onClick={toggleTheme} className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="flex items-center gap-2 border-l border-slate-200 dark:border-slate-600 pl-3 md:pl-4 cursor-pointer">
          <div className="w-8 h-8 rounded-full bg-[#4A628A] text-white flex items-center justify-center font-bold text-sm">A</div>
          <div className="hidden sm:block text-left"><p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-none">Admin</p></div>
          <ChevronDown size={14} className="text-slate-400" />
        </div>
      </div>
    </header>
  );
}

/* ───────────────────────── Komponen Utama ───────────────────────── */

export default function MonitoringStok() {
  const [data, setData] = useState<DataSet>(() => sample());
  const [loading, setLoading] = useState(true);
  const [usingSample, setUsingSample] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [updated, setUpdated] = useState(() => new Date());
  const [site, setSite] = useState('all');
  const [q, setQ] = useState('');
  const [mf, setMf] = useState<'all' | Level>('all');
  const [ms, setMs] = useState<[number, number]>([-1, 1]);
  const [mpf, setMpf] = useState('');
  const [mpt, setMpt] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState<Lang>('id');
  const t = TXT[lang];

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const d = await loadFromSupabase();
        if (!alive) return;
        if (d) { setData(d); setUsingSample(false); }
        else { setData(sample()); setUsingSample(true); }
      } catch (e) {
        if (!alive) return;
        setData(sample());
        setUsingSample(true);
        setLoadErr(e instanceof Error ? e.message : 'Gagal memuat data dari Supabase.');
      } finally {
        if (alive) { setUpdated(new Date()); setLoading(false); }
      }
    })();
    return () => { alive = false; };
  }, []);

  const sites = useMemo(
    () => [...new Set(data.stok.map((x) => x.site))].sort((a, b) => {
      const ia = SITES.indexOf(a); const ib = SITES.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    }), [data]
  );
  useEffect(() => { if (site !== 'all' && !sites.includes(site)) setSite('all'); }, [sites, site]);

  const P = useMemo(() => mper(data, mpf, mpt), [data, mpf, mpt]);
  const c0 = useMemo(() => calc(data, site, P.os), [data, site, P.os]);
  const lvs = (l: Level) => c0.filter((x) => x.lv === l).length;
  const pl = plab(P.os);

  const c = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const r = c0.filter((x) =>
      (mf === 'all' || x.lv === mf) &&
      (!qq || [x.nama, x.k, x.pw.no_pr, x.pw.no_po, x.pw.vendor, x.pw.purchaser].join(' ').toLowerCase().includes(qq))
    );
    if (ms[0] >= 0) { const f = SK[ms[0]]; r.sort((a, b) => cmp(f(a), f(b)) * ms[1]); }
    return r;
  }, [c0, q, mf, ms]);

  const H = t.th.map((h, i) => i === 5 ? `${h} ${pl}` : i === 7 ? `${h} ${pl}` : h);
  const nz = (v: number) => (v ? fmt(v) : '-');

  function exportXlsx() {
    const R = c.map((x) => [
      x.k, x.nama, x.uom, x.stok, +x.safety.toFixed(2), x.fb, +x.fh.toFixed(2), x.real, x.sisa,
      dOnly(x.hab) || '', x.hs === 'below' ? 'Sudah di bawah' : dOnly(x.hs) || '',
      x.pw.no_pr, x.pw.qty_pr || '', isoD(x.pw.d_pr), x.pw.no_po, x.pw.qty_po || '', isoD(x.pw.d_po),
      x.pw.vendor, x.pw.purchaser, x.lv === 'aman' ? t.aman : x.lv === 'waspada' ? t.waspada : t.kritis, x.sf,
    ]);
    const ws = XLSX.utils.aoa_to_sheet([H, ...R], { cellDates: true });
    ws['!cols'] = H.map((h, i) => ({ wch: Math.min(36, Math.max(11, h.length + 2, ...R.slice(0, 80).map((r) => (r[i] instanceof Date ? 12 : String(r[i] ?? '').length + 2)))) }));
    Object.keys(ws).forEach((a) => { const cell = ws[a] as XLSX.CellObject | undefined; if (a[0] !== '!' && cell && cell.t === 'd') cell.z = 'dd-mmm-yyyy'; });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoring Stok');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Diekspor', stamp(updated)], ['Site', site === 'all' ? t.allSites : site], ['Periode forecast', pl]]), 'Informasi');
    XLSX.writeFile(wb, `Monitoring-Stok_${slug(site === 'all' ? 'Semua-site' : site)}_${iso(new Date())}.xlsx`, { cellDates: true });
  }

  const onSort = (i: number) => setMs((p) => (p[0] === i ? [i, -p[1] as number] : [i, 1]));

  const rows: ReactNode[][] = c.map((x) => {
    const dd = x.hab ? Math.ceil((x.hab.getTime() - NOW.getTime()) / 864e5) : null;
    const p = x.pw;
    return [
      x.k, x.nama, x.uom, fmt(x.stok), fmt(x.safety), fmt(x.fb), fmt1(x.fh), fmt(x.real),
      x.sisa < 0 ? <span style={{ color: 'var(--bad)' }}>{fmt(x.sisa)}</span> : fmt(x.sisa),
      x.hab && dd !== null ? <Tag c={dayCls(dd)}>{dfmt(x.hab)}</Tag> : '-',
      x.hs === 'below' ? <Tag c="bad">Sudah di bawah</Tag> : x.hs ? <Tag c={dayCls(Math.ceil((x.hs.getTime() - NOW.getTime()) / 864e5))}>{dfmt(x.hs)}</Tag> : '-',
      p.no_pr || '-', nz(p.qty_pr), dstr(p.d_pr), p.no_po || '-', nz(p.qty_po), dstr(p.d_po), p.vendor || '-', p.purchaser || '-',
      <Tag c={LV_CLS[x.lv]}>{x.lv === 'aman' ? t.aman : x.lv === 'waspada' ? t.waspada : t.kritis}</Tag>,
      <Tag c={SFC[x.sf]}>{x.sf}</Tag>,
    ];
  });

  return (
    <div className="min-h-screen w-full bg-[#F5F7FB] dark:bg-slate-900 transition-colors duration-300">
      <div className="hidden md:block">
        <Sidebar mobileOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      </div>
      <main className="w-full md:pl-[76px]">
        <div className="relative">
          <TopBar lang={lang} setLang={setLang} />
        </div>
        <div className="w-full px-4 sm:px-6 lg:px-8 py-7">
          <div className="dpr-mon">
            <style>{CSS}</style>

            <h2 className="ttl">
              {t.title}
              <span className="info" tabIndex={0} role="button" aria-label="Informasi">
                <i>i</i>
                <span className="tip">
                  {INFO.map((t, i) => (
                    <span key={i}>{t}{i < INFO.length - 1 && (<><br /><br /></>)}</span>
                  ))}
                </span>
              </span>
            </h2>

            {P.err && <p className="note">{P.err} Tabel menampilkan bulan berjalan.</p>}
            {usingSample && !loading && (
              <p className="note">{loadErr ? `Gagal memuat data Supabase (${loadErr}). ` : 'Data Supabase masih kosong. '}Menampilkan data contoh.</p>
            )}

            <div className="sites">
              <label className="sel">
                {t.site}
                <select aria-label="Site" value={site} onChange={(e) => setSite(e.target.value)}>
                  <option value="all">{t.allSites}</option>
                  {sites.map((x) => (<option key={x} value={x}>{x}</option>))}
                </select>
              </label>
            </div>

            <div className="tbar">
              <div className="sbar">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
                </svg>
                <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.searchPlaceholder} aria-label="Cari" />
                <select aria-label="Filter" value={mf} onChange={(e) => setMf(e.target.value as 'all' | Level)}>
                  <option value="all">{t.condition} ({c0.length})</option>
                  <option value="aman">{t.aman} ({lvs('aman')})</option>
                  <option value="waspada">{t.waspada} ({lvs('waspada')})</option>
                  <option value="kritis">{t.kritis} ({lvs('kritis')})</option>
                </select>
              </div>

              <div className="sel">
                {t.period}
                <div className="dr">
                  <input type="date" value={P.f} onChange={(e) => setMpf(e.target.value)} aria-label="Tanggal mulai" />
                  <span>s.d</span>
                  <input type="date" value={P.t} onChange={(e) => setMpt(e.target.value)} aria-label="Tanggal akhir" />
                </div>
              </div>

              <button className="exp" onClick={exportXlsx} disabled={loading}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4v11M7 11l5 5 5-5" /><path d="M4 19h16" />
                </svg>
                <span>{t.export}</span>
              </button>
            </div>

            <div className="hint">Geser ke samping untuk melihat kolom lainnya</div>
            <div className="wrap">
              <table className="mon">
                <thead>
                  <tr>
                    {H.map((h, i) => (
                      <th key={i}>
                        <button className="sh" onClick={() => onSort(i)}>
                          {h}
                          {ms[0] === i ? (ms[1] > 0 ? ' ▲' : ' ▼') : ''}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, ri) => (
                    <tr key={c[ri].k}>{r.map((cell, ci) => (<td key={ci}>{cell}</td>))}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loading && <p className="sub">{t.loading}</p>}
            {!loading && !c.length && <p className="sub">{t.noData}</p>}
          </div>
        </div>
      </main>
    </div>
  );
}