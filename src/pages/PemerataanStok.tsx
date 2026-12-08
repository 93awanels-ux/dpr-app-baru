// src/pages/PemerataanStok.tsx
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

const pad2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0);
const slug = (s: string) => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mlabel = (o: number) => { const d = new Date(CY, CM + o, 1); return BI[d.getMonth()] + ' ' + d.getFullYear(); };
const plab = (os: number[]) => !os.length ? '-' : os.length > 1 ? mlabel(os[0]) + ' - ' + mlabel(os[os.length - 1]) : mlabel(os[0]);
const stamp = (u: Date) => u.getDate() + ' ' + BI[u.getMonth()] + ' ' + u.getFullYear() + ', ' + pad2(u.getHours()) + ':' + pad2(u.getMinutes());

/* ───────────────────────── Kamus Terjemahan ───────────────────────── */

type Lang = 'id' | 'en';
const TXT = {
  id: {
    title: 'Pemerataan Stok Antar Gudang',
    info: 'Setiap baris adalah satu material di satu gudang (lokasi penyimpanan). Saran Kirim hanya muncul jika ada gudang defisit di site yang sama.',
    site: 'Site', allSites: 'Semua site', searchPlaceholder: 'Cari material, gudang…', condition: 'Semua status',
    period: 'Rentang periode forecast', export: 'Unduh Excel',
    th: ['Material', 'Deskripsi Material', 'Satuan', 'Lokasi Penyimpanan', 'Stok Saat Ini', 'Forecast', 'Realisasi', 'Sisa Forecast', 'Cakupan Stok', 'Stok Ideal', 'Selisih', 'Status Stok', 'Saran'],
    surplus: 'Surplus', seimbang: 'Seimbang', defisit: 'Defisit',
    noData: 'Tidak ada data yang cocok.', loading: 'Memuat data…', updated: 'Data diperbarui',
    send: 'Kirim', recv: 'Terima', unit: 'unit', month: 'bln',
  },
  en: {
    title: 'Stock Balancing Across Warehouses',
    info: 'Each row is one material in one warehouse (storage location). The Send suggestion only appears when a warehouse at the same site has a deficit.',
    site: 'Site', allSites: 'All sites', searchPlaceholder: 'Search material, warehouse…', condition: 'All statuses',
    period: 'Forecast period range', export: 'Export Excel',
    th: ['Material', 'Material Description', 'UoM', 'Storage Location', 'Current Stock', 'Forecast', 'Actual', 'Remaining Forecast', 'Stock Coverage', 'Ideal Stock', 'Difference', 'Stock Status', 'Suggestion'],
    surplus: 'Surplus', seimbang: 'Balanced', defisit: 'Deficit',
    noData: 'No matching data.', loading: 'Loading data…', updated: 'Data updated',
    send: 'Send', recv: 'Receive', unit: 'units', month: 'mo',
  }
};

/* ───────────────────────── Tipe ───────────────────────── */

interface StokRow { kode: string; nama: string; site: string; gudang: string; satuan: string; stok: number }
interface PlanRow { kode: string; site: string; gudang: string; o: number; qty: number }
interface DataSet { stok: StokRow[]; fc: PlanRow[]; real: PlanRow[] }
type Status = 'Surplus' | 'Seimbang' | 'Defisit';
type Saran = { t: 'recv' | 'send'; n: number } | null;
interface PmRow {
  k: string; nama: string; satuan: string; site: string; gudang: string; stok: number;
  fb: number; re: number; sisa: number; ideal: number; d: number; st: Status; sa: Saran;
}
type Row = Record<string, unknown>;

/* ───────────────────────── Data dummy (fallback) ───────────────────────── */

const SITES = ['Terbanggi', 'Way Kambas', 'PIR1', 'PIR4', 'PIR6', 'PIR7'];
const SG: Record<string, string[]> = {
  Terbanggi: ['Gudang Utama', 'Gudang Spare Part', 'Gudang Umum', 'Gudang Lainnya'],
  'Way Kambas': ['Gudang Way Kambas'], PIR1: ['Gudang PIR1'],
  PIR4: ['Gudang PIR4 Utama', 'Gudang PIR4 Spare Part'], PIR6: ['Gudang PIR6'], PIR7: ['Gudang PIR7'],
};
const ITEMS: [string, string, number][] = [
  ['BRG-001', 'Oli Mesin 1L', 900], ['BRG-002', 'Filter Udara', 400], ['BRG-003', 'Kampas Rem', 600], ['BRG-004', 'Aki 45Ah', 250],
  ['BRG-005', 'Busi Iridium', 800], ['BRG-006', 'V-Belt', 300], ['BRG-007', 'Lampu LED', 500], ['BRG-008', 'Wiper Blade', 350],
];
const rnd = (i: number) => { const x = Math.sin(i * 9301 + 49297) * 233280; return x - Math.floor(x); };

function sample(): DataSet {
  const D: DataSet = { stok: [], fc: [], real: [] };
  const SS = [0.3, 0.2, 0.12, 0.15, 0.12, 0.11];
  const SGS: Record<string, number[]> = {
    Terbanggi: [0.35, 0.25, 0.2, 0.2], 'Way Kambas': [1], PIR1: [1], PIR4: [0.5, 0.5], PIR6: [1], PIR7: [1],
  };
  let s = 1;
  const UOM = ['L', 'PCS', 'SET', 'PCS', 'PCS', 'PCS', 'PCS', 'PCS'];
  const RT = [3, 0.7, 1.2, 0.45, 2.4, 1.5, 1, 1.9];
  const SF = [1, 0.9, 1.35, 0.75, 1.1, 0.85];
  const RM = [0.82, 0.98, 1.1, 0.5, 0, 0.78, 0.85, 0.85];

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
  }));
  return D;
}

/* ───────────────────────── Supabase ───────────────────────── */

const s = (v: unknown) => (v == null ? '' : String(v).trim());
const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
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
  const [stockRows, fcRows, actRows, matRows] = await Promise.all([
    fetchAll('stock_snapshots', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('forecasts', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('actuals', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('materials', ['code']),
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
    return { kode: code, nama: m?.nama ?? code, site: s(r.site_code), gudang: s(r.warehouse_code), satuan: m?.satuan ?? 'PCS', stok: num(r.qty) };
  }).filter((x) => x.kode && x.site);

  const toPlan = (rows: Row[]): PlanRow[] => rows.flatMap((r) => {
    const o = periodOffset(pick(r, PERIOD_KEYS));
    const kode = s(r.material_code); const site = s(r.site_code);
    return o === null || !kode || !site ? [] : [{ kode, site, gudang: s(r.warehouse_code), o, qty: num(r.qty) }];
  });

  return { stok, fc: toPlan(fcRows), real: toPlan(actRows) };
}

/* ───────────────────────── Logika Pemerataan ───────────────────────── */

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

function buildPm(data: DataSet, site: string, os: number[]): PmRow[] {
  const sel = new Set(os);
  const key = (k: string, st: string, g: string) => k + '\u0000' + st + '\u0000' + g;
  const fcMap = new Map<string, number>();
  const reMap = new Map<string, number>();
  data.fc.forEach((f) => { if (sel.has(f.o)) { const kk = key(f.kode, f.site, f.gudang); fcMap.set(kk, (fcMap.get(kk) ?? 0) + f.qty); } });
  data.real.forEach((f) => { if (sel.has(f.o)) { const kk = key(f.kode, f.site, f.gudang); reMap.set(kk, (reMap.get(kk) ?? 0) + f.qty); } });

  const groups = new Map<string, StokRow[]>();
  data.stok.forEach((x) => {
    if (site !== 'all' && x.site !== site) return;
    const g = x.kode + '\u0000' + x.site;
    const arr = groups.get(g);
    if (arr) arr.push(x); else groups.set(g, [x]);
  });

  const out: PmRow[] = [];
  groups.forEach((S) => {
    const L = S.map((x) => {
      const kk = key(x.kode, x.site, x.gudang);
      const fb = fcMap.get(kk) ?? 0;
      const re = reMap.get(kk) ?? 0;
      const sisa = fb - re;
      const ideal = Math.max(0, sisa);
      return { x, fb, re, sisa, ideal, d: Math.round(x.stok - ideal) };
    });
    const hasDef = L.some((o) => o.d < 0);
    L.forEach((o) => {
      const st: Status = o.d > 0 ? 'Surplus' : o.d < 0 ? 'Defisit' : 'Seimbang';
      const sa: Saran = o.d < 0 ? { t: 'recv', n: -o.d } : o.d > 0 && hasDef ? { t: 'send', n: o.d } : null;
      out.push({
        k: o.x.kode, nama: o.x.nama, satuan: o.x.satuan || 'PCS', site: o.x.site, gudang: o.x.gudang, stok: o.x.stok,
        fb: o.fb, re: o.re, sisa: o.sisa, ideal: o.ideal, d: o.d, st, sa,
      });
    });
  });
  return out;
}

const ST_CLS: Record<Status, string> = { Surplus: 'ok', Seimbang: 'yel', Defisit: 'bad' };
const Tag = ({ c, children }: { c: string; children: ReactNode }) => <span className={`tag ${c}`}>{children}</span>;

const INFO = [
  'Setiap baris adalah satu material di satu gudang (lokasi penyimpanan). Saran Kirim hanya muncul jika ada gudang defisit di site yang sama.',
  'Rentang periode forecast menentukan bulan pada kolom Forecast dan Realisasi.',
  'Sisa Forecast = Forecast dikurangi Realisasi.',
  'Stok Ideal = kebutuhan gudang yang masih harus dipenuhi, yaitu Sisa Forecast.',
  'Status Stok: Surplus jika Selisih lebih dari 0, Seimbang jika Selisih sama dengan 0, Defisit jika Selisih kurang dari 0.'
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
.dpr-mon .tag{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;line-height:1.4}
.dpr-mon .tag.ok{color:var(--ok);background:var(--okb)}.dpr-mon .tag.warn,.dpr-mon .tag.yel{color:var(--warn);background:var(--warnb)}
.dpr-mon .tag.bad{color:var(--bad);background:var(--badb)}.dpr-mon .tag.inf{color:var(--inf);background:var(--infb)}.dpr-mon .tag.mut{color:var(--mute);background:var(--thead)}
.dpr-mon .pm td,.dpr-mon .pm th{text-align:left}
.dpr-mon .pm td:nth-child(n+5):nth-child(-n+11),.dpr-mon .pm th:nth-child(n+5):nth-child(-n+11){text-align:right}
.dpr-mon table.pm{min-width:1750px}
.dpr-mon .pm td:first-child,.dpr-mon .pm th:first-child{position:sticky;left:0;z-index:1;background:var(--card);font-weight:600}
.dpr-mon .pm th:first-child{background:var(--thead)}
.dpr-mon .pm tbody tr:hover td:first-child{background:var(--hov)}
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
 .dpr-mon .pm td:first-child{box-shadow:2px 0 0 var(--line)}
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

/* ───────────────────────── Halaman Utama ───────────────────────── */

export default function PemerataanStok() {
  const [data, setData] = useState<DataSet>(() => sample());
  const [loading, setLoading] = useState(true);
  const [usingSample, setUsingSample] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [site, setSite] = useState('all');
  const [q, setQ] = useState('');
  const [sf, setSf] = useState<'all' | Status>('all');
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
        setLoadErr(e instanceof Error ? e.message : '-');
      } finally {
        if (alive) { setUpdatedAt(new Date()); setLoading(false); }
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
  const pmRows = useMemo(() => buildPm(data, site, P.os), [data, site, P.os]);
  const pl = plab(P.os);
  const cn = (l: Status) => pmRows.filter((x) => x.st === l).length;

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return pmRows.filter((x) =>
      (sf === 'all' || x.st === sf) &&
      (!qq || [x.k, x.nama, x.gudang, site === 'all' ? x.site : ''].join(' ').toLowerCase().includes(qq))
    );
  }, [pmRows, q, sf, site]);

  const H = [
    t.th[0], t.th[1], t.th[2], t.th[3], t.th[4],
    t.th[5] + ' ' + pl, t.th[6] + ' ' + pl, t.th[7], t.th[8], t.th[9],
    t.th[10], t.th[11], t.th[12],
  ];
  const saranText = (sa: Saran) => (sa ? (sa.t === 'recv' ? t.recv : t.send) + ' ' + Math.round(sa.n) + ' ' + t.unit : '-');

  const stamp = (u: Date) =>
    u.getDate() + ' ' + BI[u.getMonth()] + ' ' + u.getFullYear() + ', ' + pad2(u.getHours()) + ':' + pad2(u.getMinutes());

  function exportXlsx() {
    const HX = [...H.slice(0, 3), t.site, ...H.slice(3)];
    const R = filtered.map((x) => [
      x.k, x.nama, x.satuan, x.site, x.gudang, x.stok, x.fb, x.re, x.sisa,
      x.sisa > 0 ? +(x.stok / x.sisa).toFixed(2) : '', x.ideal, x.d, t[x.st.toLowerCase() as 'surplus' | 'seimbang' | 'defisit'], saranText(x.sa),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([HX, ...R]);
    ws['!cols'] = HX.map((h, i) => ({ 
      wch: Math.min(36, Math.max(11, h.length + 2, ...R.slice(0, 80).map((r) => String(r[i] ?? '').length + 2))) 
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, t.title.slice(0, 31));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Diekspor', stamp(updatedAt)], [t.site, site === 'all' ? t.allSites : site], [t.period, pl]]), 'Informasi');
    XLSX.writeFile(wb, `Pemerataan-Stok_${slug(site === 'all' ? 'Semua-site' : site)}_${iso(new Date())}.xlsx`);
  }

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
                <span className="tip">{t.info}</span>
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
                <select aria-label="Filter" value={sf} onChange={(e) => setSf(e.target.value as 'all' | Status)}>
                  <option value="all">{t.condition} ({pmRows.length})</option>
                  <option value="Defisit">{t.defisit} ({cn('Defisit')})</option>
                  <option value="Surplus">{t.surplus} ({cn('Surplus')})</option>
                  <option value="Seimbang">{t.seimbang} ({cn('Seimbang')})</option>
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
              <table className="pm">
                <thead>
                  <tr>{H.map((h, i) => (<th key={i}>{h}</th>))}</tr>
                </thead>
                <tbody>
                  {filtered.map((x) => (
                    <tr key={x.k + '|' + x.site + '|' + x.gudang}>
                      <td>{x.k}</td>
                      <td>{x.nama}</td>
                      <td>{x.satuan}</td>
                      <td>{x.gudang}{site === 'all' && (<><br /><small style={{ color: 'var(--mute)' }}>{x.site}</small></>)}</td>
                      <td>{Math.round(x.stok).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td>{Math.round(x.fb).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td>{Math.round(x.re).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td>{x.sisa < 0 ? <span style={{ color: 'var(--bad)' }}>{Math.round(x.sisa).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</span> : Math.round(x.sisa).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td>{x.sisa > 0 ? (x.stok / x.sisa).toFixed(1) + ' ' + t.month : '-'}</td>
                      <td>{Math.round(x.ideal).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td>{(x.d > 0 ? '+' : '') + Math.round(x.d).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}</td>
                      <td><Tag c={ST_CLS[x.st]}>{t[x.st.toLowerCase() as 'surplus' | 'seimbang' | 'defisit']}</Tag></td>
                      <td>{saranText(x.sa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loading && <p className="sub">{t.loading}</p>}
            {!loading && !filtered.length && <p className="sub">{t.noData}</p>}
          </div>
        </div>
      </main>
    </div>
  );
}