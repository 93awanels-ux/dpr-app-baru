// src/pages/ForecastDeviasi.tsx
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Package, Warehouse, ChartNoAxesCombined, Upload,
  ChevronDown, LogOut, Sun, Moon
} from 'lucide-react';

/* ───────────────────────── Konfigurasi & Konstanta ───────────────────────── */

const NAVIGATION = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
  { label: 'Monitoring Stok', icon: Package, path: '/monitoring-stok' },
  { label: 'Pemerataan Stok', icon: Warehouse, path: '/pemerataan-stok' },
  { label: 'Forecast Deviasi', icon: ChartNoAxesCombined, path: '/forecast-deviasi' },
  { label: 'Unggah Data', icon: Upload, path: '/unggah-data' },
];

const BI = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW = new Date();
const CY = NOW.getFullYear();
const CM = NOW.getMonth();

type Lang = 'id' | 'en';

const TXT = {
  id: {
    title: 'Akurasi Forecast',
    info: 'Perbandingan forecast dan realisasi per material. Deviasi = Realisasi - Forecast. Akurasi = 100% - |Deviasi (%)|.',
    site: 'Site', allSites: 'Semua site', period: 'Rentang periode forecast',
    searchPlaceholder: 'Cari material atau deskripsi…', export: 'Unduh Excel',
    th: ['Material', 'Deskripsi Material', 'Satuan', 'Forecast', 'Realisasi', 'Deviasi', 'Deviasi (%)', 'Akurasi (%)'],
    total: 'Total / rata-rata', loading: 'Memuat data…', noData: 'Tidak ada data yang cocok.',
    updated: 'Data diperbarui',
    notes: {
      prorate: 'Bulan berjalan ({m}): forecast dihitung proporsional sampai tanggal {d}, sesuai realisasi yang tercatat sampai hari ini.',
      compare: 'Deviasi dan Akurasi hanya membandingkan bulan yang sudah memiliki realisasi ({range}).',
      noActual: 'Belum ada bulan dengan realisasi pada rentang ini.',
    }
  },
  en: {
    title: 'Forecast Accuracy',
    info: 'Forecast vs actual comparison per material. Deviation = Actual - Forecast. Accuracy = 100% - |Deviation (%)|.',
    site: 'Site', allSites: 'All sites', period: 'Forecast period range',
    searchPlaceholder: 'Search material or description…', export: 'Export Excel',
    th: ['Material', 'Material Description', 'UoM', 'Forecast', 'Actual', 'Deviation', 'Deviation (%)', 'Accuracy (%)'],
    total: 'Total / average', loading: 'Loading data…', noData: 'No matching data.',
    updated: 'Data updated',
    notes: {
      prorate: 'Current month ({m}): forecast is prorated up to day {d}, matching the actuals recorded so far.',
      compare: 'Deviation and Accuracy only compare months that already have actuals ({range}).',
      noActual: 'No month in this range has actuals yet.',
    }
  }
};

/* ───────────────────────── Tipe ───────────────────────── */

interface PlanRow { kode: string; site: string; gudang: string; o: number; qty: number }
interface DataSet { fc: PlanRow[]; real: PlanRow[]; mat: Map<string, { nama: string; satuan: string }> }
interface Item { k: string; nama: string; uom: string; fc: number[]; re: number[]; ac: (number | null)[] }
interface Mon { fc: number; re: number; has: boolean; acc: number }
type Row = Record<string, unknown>;

/* ───────────────────────── Util ───────────────────────── */

const pad2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0);
const slug = (s: string) => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const avg = (a: (number | null)[]) => { const v = a.filter((x): x is number => x !== null); return v.length ? sum(v, (x) => x) / v.length : null; };
const accCls = (a: number) => (a > 0.95 ? 'ok' : a >= 0.9 ? 'warn' : 'bad');
const Tag = ({ c, children }: { c: string; children: ReactNode }) => <span className={`tag ${c}`}>{children}</span>;

/* ───────────────────────── Supabase Fetch ───────────────────────── */

const s = (v: unknown) => (v == null ? '' : String(v).trim());
const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const pick = (r: Row, keys: string[]) => { for (const k of keys) if (r[k] != null && r[k] !== '') return r[k]; return undefined; };
const PERIOD_KEYS = ['month', 'period', 'period_month', 'date'];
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
  const [fcRows, actRows, matRows] = await Promise.all([
    fetchAll('forecasts', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('actuals', ['material_code', 'site_code', 'warehouse_code']),
    fetchAll('materials', ['code']),
  ]);
  if (!fcRows.length) return null;

  const mat = new Map<string, { nama: string; satuan: string }>();
  matRows.forEach((m) => {
    const code = s(m.code);
    if (code) mat.set(code, { nama: s(pick(m, ['description', 'material_description', 'name', 'nama'])) || code, satuan: s(pick(m, ['uom', 'unit', 'satuan'])) || 'PCS' });
  });

  const toPlan = (rows: Row[]): PlanRow[] => rows.flatMap((r) => {
    const o = periodOffset(pick(r, PERIOD_KEYS));
    const kode = s(r.material_code); const site = s(r.site_code);
    return o === null || !kode || !site ? [] : [{ kode, site, gudang: s(r.warehouse_code), o, qty: num(r.qty) }];
  });

  return { fc: toPlan(fcRows), real: toPlan(actRows), mat };
}

/* ───────────────────────── Logika Deviasi ───────────────────────── */

function perOs(data: DataSet, PF: string, PT: string) {
  const f = PF || iso(new Date(CY, CM - 6, 1));
  const t = PT || iso(new Date(CY, CM, 0));
  const td = iso(NOW);
  if (f > t) return { f, t, os: [] as number[], err: 'Tanggal mulai harus sebelum tanggal akhir.' };
  const mn = Math.min(0, ...new Set(data.real.map((x) => x.o)));
  const mx = Math.max(0, ...new Set(data.fc.map((x) => x.o)));
  const os: number[] = [];
  for (let o = mn; o <= mx; o++) {
    const ms = iso(new Date(CY, CM + o, 1));
    const me = iso(new Date(CY, CM + o + 1, 0));
    if (f <= ms && t >= (o === 0 && td < me ? td : me)) os.push(o);
  }
  return { f, t, os, err: os.length ? '' : 'Tidak ada bulan penuh dengan data di rentang ini.' };
}

function accDetail(data: DataSet, site: string, os: number[], q: string) {
  const SEP = '\u0000';
  const F = data.fc.filter((x) => site === 'all' || x.site === site);
  const ks = new Set(F.map((x) => x.kode + SEP + x.site + SEP + x.gudang));
  const R = data.real.filter((x) => ks.has(x.kode + SEP + x.site + SEP + x.gudang));
  const sel = new Set(os);
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const fcS = new Map<string, number>();
  const reS = new Map<string, number>();
  F.forEach((x) => { if (sel.has(x.o)) add(fcS, x.kode + SEP + x.o, x.qty); });
  R.forEach((x) => { if (sel.has(x.o)) add(reS, x.kode + SEP + x.o, x.qty); });

  const days = new Date(CY, CM + 1, 0).getDate();
  const qq = q.trim().toLowerCase();
  const items: Item[] = [];
  [...new Set(F.map((x) => x.kode))].forEach((k) => {
    const nama = data.mat.get(k)?.nama ?? k;
    if (qq && !(k + ' ' + nama).toLowerCase().includes(qq)) return;
    const fc: number[] = []; const re: number[] = []; const ac: (number | null)[] = [];
    os.forEach((o) => {
      const pr = o === 0 ? NOW.getDate() / days : 1;
      const f = Math.round((fcS.get(k + SEP + o) ?? 0) * pr);
      const r = reS.get(k + SEP + o) ?? 0;
      fc.push(f); re.push(r);
      ac.push(r ? Math.max(0, 1 - Math.abs(r - f) / r) : null);
    });
    items.push({ k, nama, uom: data.mat.get(k)?.satuan ?? 'PCS', fc, re, ac });
  });

  const mon: Mon[] = os.map((_o, i) => {
    const a = items.map((x) => x.ac[i]).filter((v): v is number => v !== null);
    return { fc: sum(items, (x) => x.fc[i]), re: sum(items, (x) => x.re[i]), has: a.length > 0, acc: a.length ? sum(a, (v) => v) / a.length : 0 };
  });
  const ro = new Set(data.real.map((x) => x.o));
  return { items, mon, cmp: os.map((o) => ro.has(o)) };
}

/* ───────────────────────── CSS ───────────────────────── */

const CSS = `
.dpr-mon{--bg:#F3F4F6;--card:#fff;--ink:#2F3640;--mute:#6B7280;--line:#E5E7EB;--bd:#D5DAE1;--brand:#4A628A;--brand-d:#3E5377;--onb:#fff;--sel:#EAEEF5;--hov:#F8F9FA;--thead:#F1F3F5;--side:#4A628A;
--ok:#0F5132;--okb:#D1E7DD;--warn:#664D03;--warnb:#FFF3CD;--bad:#842029;--badb:#F8D7DA;--inf:#084298;--infb:#CFE2FF;--sh:0 4px 6px -1px rgba(0,0,0,.05);--r:12px;color-scheme:light;
background:var(--bg);color:var(--ink);font:400 14px/1.5 "IBM Plex Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased;padding:24px;min-width:0;min-height:100%}
:root[data-theme="dark"] .dpr-mon,.dark .dpr-mon{--bg:#1B2130;--card:#252C3B;--ink:#E6E9EF;--mute:#9AA4B5;--line:#343D50;--bd:#3E475C;--brand:#8FA8D4;--brand-d:#A5BADF;--onb:#1B2130;--sel:#2F3A52;--hov:#2B3447;--thead:#2D3649;--side:#2B3550;
--ok:#A9DCC2;--okb:#1F3D31;--warn:#F1D98B;--warnb:#4A3F1B;--bad:#F1B0B6;--badb:#4A2328;--inf:#AFCBF5;--infb:#22385E;color-scheme:dark}
.dpr-mon *{box-sizing:border-box}
.dpr-mon h1,.dpr-mon h2{color:var(--ink)}
.dpr-mon h2{font-size:16px;margin:0 0 4px;font-weight:600}
.dpr-mon .sub{color:var(--mute);margin:0 0 16px}
.dpr-mon button,.dpr-mon input,.dpr-mon select{font:inherit;color:var(--ink)}
.dpr-mon button{border:1px solid var(--bd);background:var(--card);padding:7px 14px;border-radius:8px;cursor:pointer;transition:background .15s,border-color .15s,box-shadow .15s}
.dpr-mon button:hover{border-color:var(--brand);background:var(--hov)}
.dpr-mon button:disabled{opacity:.55;cursor:not-allowed}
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
.dpr-mon .tag.ok{color:var(--ok);background:var(--okb)}.dpr-mon .tag.warn{color:var(--warn);background:var(--warnb)}
.dpr-mon .tag.bad{color:var(--bad);background:var(--badb)}.dpr-mon .tag.inf{color:var(--inf);background:var(--infb)}
.dpr-mon .fd td,.dpr-mon .fd th{text-align:left}
.dpr-mon .fd td:nth-child(n+4),.dpr-mon .fd th:nth-child(n+4){text-align:right}
.dpr-mon .fd td:first-child,.dpr-mon .fd th:first-child{position:sticky;left:0;z-index:1;background:var(--card);font-weight:600}
.dpr-mon .fd th:first-child{background:var(--thead)}
.dpr-mon .fd tbody tr:hover td:first-child{background:var(--hov)}
@keyframes dprFadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.dpr-mon .tbar,.dpr-mon .wrap{animation:dprFadeUp .4s ease both}
@media(prefers-reduced-motion:reduce){.dpr-mon *{animation:none!important}}
@media(max-width:760px){
 .dpr-mon{padding:14px}
 .dpr-mon .hint{display:block;font-size:12px;color:var(--mute);margin:0 0 6px}
 .dpr-mon .tbar,.dpr-mon .sites{flex-direction:column;align-items:stretch}
 .dpr-mon .sbar{width:100%}.dpr-mon .sbar input{flex:1;width:auto;min-width:0}
 .dpr-mon .sbar input,.dpr-mon .sel select,.dpr-mon input[type=date],.dpr-mon .exp{min-height:44px}
 .dpr-mon .dr input[type=date]{flex:1}
 .dpr-mon .tbar .exp{margin-left:0}.dpr-mon .exp{justify-content:center}
 .dpr-mon .ttl{font-size:15px}
 .dpr-mon .fd td:first-child{box-shadow:2px 0 0 var(--line)}
}`;

/* ───────────────────────── Komponen Layout ───────────────────────── */

function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [hovered, setHovered] = useState(false);

  return (
    <aside
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`fixed left-0 top-0 z-50 h-screen bg-[#4A628A] dark:bg-slate-800 text-white transition-all duration-300 ease-in-out ${hovered ? 'w-64' : 'w-[76px]'} flex flex-col shadow-xl`}
    >
      <div className="h-20 flex items-center justify-center border-b border-white/10 px-3 overflow-hidden">
        <img src="/ggf-logo.png" alt="Great Giant Foods" className={`object-contain transition-all duration-300 ${hovered ? 'w-48' : 'w-12'} brightness-0 invert`} />
      </div>
      <nav className="flex-1 py-6 px-3 space-y-2">
        {NAVIGATION.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.path;
          return (
            <button key={item.path} onClick={() => navigate(item.path)} title={!hovered ? item.label : ''} className={`w-full flex items-center gap-4 rounded-xl px-3 py-3 transition-all ${active ? 'bg-white text-[#4A628A] shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={21} className="shrink-0" />
              <span className={`text-sm font-medium whitespace-nowrap transition-all duration-200 ${hovered ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>{item.label}</span>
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
        <div><h1 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">DEMAND PLANNER REPORTING</h1><p className="text-xs text-slate-400 dark:text-slate-400">Warehouse & Distribution - Dept.</p></div>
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

export default function ForecastDeviasi() {
  const [lang, setLang] = useState<Lang>('id');
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [data, setData] = useState<DataSet>(() => ({ fc: [], real: [], mat: new Map() }));
  const [loading, setLoading] = useState(true);
  const [usingSample, setUsingSample] = useState(false);
  const [loadErr, setLoadErr] = useState('');

  const [site, setSite] = useState('all');
  const [q, setQ] = useState('');
  const [pf, setPf] = useState('');
  const [pt, setPt] = useState('');

  const t = TXT[lang];
  const locale = lang === 'en' ? 'en-US' : 'id-ID';

  const fmt = (n: number) => Math.round(n).toLocaleString(locale);
  const mlabel = (o: number) => {
    const d = new Date(CY, CM + o, 1);
    return (lang === 'en' ? BE : BI)[d.getMonth()] + ' ' + d.getFullYear();
  };
  const plab = (os: number[]) => !os.length ? '-' : os.length > 1 ? mlabel(os[0]) + ' - ' + mlabel(os[os.length - 1]) : mlabel(os[0]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const d = await loadFromSupabase();
        if (!alive) return;
        if (d) { setData(d); setUsingSample(false); }
        else { setData({ fc: [], real: [], mat: new Map() }); setUsingSample(true); }
      } catch (e) {
        if (!alive) return;
        setData({ fc: [], real: [], mat: new Map() });
        setUsingSample(true);
        setLoadErr(e instanceof Error ? e.message : '-');
      } finally {
        if (alive) { setUpdatedAt(new Date()); setLoading(false); }
      }
    })();
    return () => { alive = false; };
  }, []);

  const sites = useMemo(() => [...new Set([...data.fc, ...data.real].map((x) => x.site))].sort((a, b) => a.localeCompare(b)), [data]);
  useEffect(() => { if (site !== 'all' && !sites.includes(site)) setSite('all'); }, [sites, site]);

  const P = useMemo(() => perOs(data, pf, pt), [data, pf, pt]);
  const D = useMemo(() => accDetail(data, site, P.os, q), [data, site, P.os, q]);

  const n = D.mon.length;
  const ci = D.cmp.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  const nc = ci.length;
  const cs = (arr: number[]) => sum(ci, (i) => arr[i]);
  const pl = plab(P.os);

  const dv = (f: number, r: number): [string, string] => {
    const e = r - f;
    const p = f ? (e / f) * 100 : 0;
    return [(e > 0 ? '+' : '') + fmt(e), (p > 0 ? '+' : '') + p.toFixed(1) + '%'];
  };
  const dvx = (fa: number[], ra: number[]): [string, string] => (nc ? dv(cs(fa), cs(ra)) : ['-', '-']);
  const tg = (a: number | null): ReactNode => (a === null ? '-' : <Tag c={accCls(a)}>{(a * 100).toFixed(1)}%</Tag>);

  const F = sum(D.mon, (m) => m.fc);
  const R = sum(D.mon, (m) => m.re);
  const mf = D.mon.map((m) => m.fc);
  const mr = D.mon.map((m) => m.re);
  const hm = D.mon.filter((m) => m.has);
  const am = hm.length ? sum(hm, (m) => m.acc) / hm.length : null;

  const H = [
    t.th[0], t.th[1], t.th[2], t.th[3] + ' ' + pl, t.th[4] + ' ' + pl,
    t.th[5], t.th[6], t.th[7],
  ];

  const lab = n ? mlabel(P.os[0]) + (n > 1 ? ' sampai ' + mlabel(P.os[n - 1]) : '') : '-';
  const par = P.os.includes(0) && NOW.getDate() < new Date(CY, CM + 1, 0).getDate();
  const cl = nc && nc < n ? plab(ci.map((i) => P.os[i])) : '';
  const notes: string[] = [];
  if (P.err) notes.push(P.err);
  if (par) notes.push(t.notes.prorate.replace('{m}', mlabel(0)).replace('{d}', String(NOW.getDate())));
  if (n && nc < n) notes.push(nc ? t.notes.compare.replace('{range}', cl) : t.notes.noActual);

  function exportXlsx() {
    const rows: (string | number)[][] = D.items.map((x) => {
      const f = sum(x.fc, (v) => v);
      const r = sum(x.re, (v) => v);
      const a = avg(x.ac);
      const c1 = cs(x.fc);
      const c2 = cs(x.re);
      return [x.k, x.nama, x.uom, f, r, nc ? c2 - c1 : '', nc ? (c1 ? +(((c2 - c1) / c1) * 100).toFixed(2) : 0) : '', a === null ? '' : +(a * 100).toFixed(2)];
    });
    if (n) rows.push([t.total, '', '', F, R, nc ? cs(mr) - cs(mf) : '', nc ? (cs(mf) ? +(((cs(mr) - cs(mf)) / cs(mf)) * 100).toFixed(2) : 0) : '', am === null ? '' : +(am * 100).toFixed(2)]);
    const ws = XLSX.utils.aoa_to_sheet([H, ...rows]);
    ws['!cols'] = H.map((h, i) => ({ wch: Math.min(36, Math.max(11, h.length + 2, ...rows.slice(0, 80).map((r) => String(r[i] ?? '').length + 2))) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Forecast Deviasi');
    XLSX.writeFile(wb, `Forecast-Deviasi_${slug(site === 'all' ? 'Semua-site' : site)}_${iso(new Date())}.xlsx`);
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

            {usingSample && !loading && (
              <p className="note">{loadErr ? `Gagal memuat data (${loadErr}). ` : 'Data Supabase masih kosong. '}Menampilkan data contoh.</p>
            )}

            <div className="sites">
              <label className="sel">
                {t.site}
                <select aria-label={t.site} value={site} onChange={(e) => setSite(e.target.value)}>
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
              </div>
              <div className="sel">
                {t.period}
                <div className="dr">
                  <input type="date" value={P.f} onChange={(e) => setPf(e.target.value)} aria-label="Tanggal mulai" />
                  <span>s.d</span>
                  <input type="date" value={P.t} onChange={(e) => setPt(e.target.value)} aria-label="Tanggal akhir" />
                </div>
              </div>
              <button className="exp" onClick={exportXlsx} disabled={loading || !n}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4v11M7 11l5 5 5-5" /><path d="M4 19h16" />
                </svg>
                <span>{t.export}</span>
              </button>
            </div>

            {notes.map((t, i) => (<p className="note" key={i}>{t}</p>))}

            {loading && <p className="sub">{t.loading}</p>}

            {!loading && n > 0 && D.items.length > 0 && (
              <>
                <div className="hint">Geser ke samping untuk melihat kolom lainnya</div>
                <div className="wrap">
                  <table className="fd">
                    <thead><tr>{H.map((h, i) => (<th key={i}>{h}</th>))}</tr></thead>
                    <tbody>
                      {D.items.map((x) => {
                        const e = dvx(x.fc, x.re);
                        return (
                          <tr key={x.k}>
                            <td>{x.k}</td><td>{x.nama}</td><td>{x.uom}</td>
                            <td>{fmt(sum(x.fc, (v) => v))}</td><td>{fmt(sum(x.re, (v) => v))}</td>
                            <td>{e[0]}</td><td>{e[1]}</td><td>{tg(avg(x.ac))}</td>
                          </tr>
                        );
                      })}
                      <tr>
                        <td><b>{t.total}</b></td><td></td><td></td>
                        <td><b>{fmt(F)}</b></td><td><b>{fmt(R)}</b></td>
                        <td><b>{dvx(mf, mr)[0]}</b></td><td><b>{dvx(mf, mr)[1]}</b></td>
                        <td><b>{tg(am)}</b></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {!loading && (n === 0 || D.items.length === 0) && <p className="sub">{t.noData}</p>}
          </div>
        </div>
      </main>
    </div>
  );
}