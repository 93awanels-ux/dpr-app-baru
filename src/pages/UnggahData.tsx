// src/pages/UnggahData.tsx
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Package, Warehouse, ChartNoAxesCombined, Upload,
  ChevronDown, LogOut, Sun, Moon
} from 'lucide-react';

/* ───────────────────────── Konfigurasi ───────────────────────── */

const SITES = ['Terbanggi', 'Way Kambas', 'PIR1', 'PIR4', 'PIR6', 'PIR7'];
const SITE_CODES: Record<string, string> = {
  "Terbanggi": "TER", "Way Kambas": "WK", "PIR1": "PIR1", "PIR4": "PIR4", "PIR6": "PIR6", "PIR7": "PIR7"
};

type Kind = 'stok' | 'fc' | 'real' | 'pr' | 'map';
const KINDS: Kind[] = ['stok', 'fc', 'real', 'pr', 'map'];
const UPLOAD_ORDER: Kind[] = ['map', 'stok', 'fc', 'real', 'pr'];

const RPC: Record<Kind, string> = {
  stok: 'import_stock', fc: 'import_forecast', real: 'import_actual',
  pr: 'import_procurement', map: 'import_team_map',
};

// Metadata Kartu (Teks Kolom & Memperbarui dipisah)
const CARDS: { k: Kind; titleId: string; titleEn: string; colsId: string; colsEn: string; updId: string; updEn: string; }[] = [
  { 
    k: 'stok', 
    titleId: 'Data stok', titleEn: 'Stock Data',
    colsId: 'Kolom: kode, nama, site, gudang, satuan, stok.',
    colsEn: 'Columns: code, name, site, warehouse, uom, stock.',
    updId: 'Memperbarui: Monitoring Stok dan Pemerataan stok.',
    updEn: 'Updates: Stock Monitoring and Stock Balancing.'
  },
  { 
    k: 'fc', 
    titleId: 'Data forecast', titleEn: 'Forecast Data',
    colsId: 'Kolom: kode, site, gudang, bulan, qty, bagian (opsional).',
    colsEn: 'Columns: code, site, warehouse, month, qty, team (optional).',
    updId: 'Memperbarui: Monitoring Stok, Pemerataan stok, dan Forecast deviasi.',
    updEn: 'Updates: Stock Monitoring, Stock Balancing, and Forecast Deviation.'
  },
  { 
    k: 'real', 
    titleId: 'Data realisasi', titleEn: 'Actual Data',
    colsId: 'Kolom: kode, site, gudang, bulan, qty.',
    colsEn: 'Columns: code, site, warehouse, month, qty.',
    updId: 'Memperbarui: Monitoring Stok dan Forecast deviasi.',
    updEn: 'Updates: Stock Monitoring and Forecast Deviation.'
  },
  { 
    k: 'pr', 
    titleId: 'Data pengadaan (PR/PO)', titleEn: 'Procurement Data (PR/PO)',
    colsId: 'Kolom: kode, site, no_pr, qty_pr, delivery_pr, no_po, qty_po, delivery_po, vendor, purchaser.',
    colsEn: 'Columns: code, site, no_pr, qty_pr, delivery_pr, no_po, qty_po, delivery_po, vendor, purchaser.',
    updId: 'Memperbarui: Monitoring Stok.',
    updEn: 'Updates: Stock Monitoring.'
  },
  { 
    k: 'map', 
    titleId: 'Data bagian', titleEn: 'Team Data',
    colsId: 'Kolom: site, gudang, bagian (pemetaan storage location ke bagian pembuat forecast).',
    colsEn: 'Columns: site, warehouse, team (mapping of storage location to the team).',
    updId: 'Memperbarui: Forecast deviasi.',
    updEn: 'Updates: Forecast Deviation.'
  },
];

const AL: Record<string, string> = {
  code: 'kode', name: 'nama', warehouse: 'gudang', stock: 'stok', month: 'bulan', pr_no: 'no_pr', po_no: 'no_po',
  team: 'bagian', user: 'bagian', department: 'bagian', commodity: 'bagian', komoditi: 'bagian',
  material: 'kode', material_description: 'nama', unit_of_measure: 'satuan', uom: 'satuan',
  storage_location: 'gudang', sloc: 'gudang', current_stock: 'stok',
  delivery_date_pr: 'delivery_pr', delivery_date_po: 'delivery_po',
};
const REQ: Record<Kind, string[]> = {
  map: ['gudang', 'bagian'], pr: ['kode'], stok: ['kode', 'nama', 'gudang', 'stok'], fc: ['kode', 'gudang', 'qty'], real: ['kode', 'gudang', 'qty'],
};

/* ───────────────────────── Kamus Terjemahan ───────────────────────── */

type Lang = 'id' | 'en';
const TXT = {
  id: {
    title: 'Unggah Data', info: 'Format CSV atau Excel (.xlsx). Nama kolom harus sama persis. Bulan ditulis dengan format TTTT-BB.',
    site: 'Site Tujuan', allSites: 'Sesuai kolom site di file (wajib diisi)',
    uploadAll: 'Unggah Semua Data', uploading: 'Mengunggah...', dragDrop: 'Tarik dan lepas file di sini',
    clickToSelect: 'atau klik untuk memilih (.csv, .xlsx)', remove: 'Hapus', rows: 'baris',
    ready: 'siap diunggah', updating: 'Memperbarui', success: 'Berhasil:', failed: 'Gagal:',
    fixError: 'Perbaiki file yang bermasalah sebelum mengunggah.', updated: 'Data diperbarui',
    onlyAdmin: 'Hanya admin yang dapat mengunggah data.',
  },
  en: {
    title: 'Upload Data', info: 'CSV or Excel (.xlsx) format. Column names must match exactly. Write months as YYYY-MM.',
    site: 'Target Site', allSites: 'Follow the site column in the file (required)',
    uploadAll: 'Upload All Data', uploading: 'Uploading...', dragDrop: 'Drag and drop a file here',
    clickToSelect: 'or click to choose a file (.csv, .xlsx)', remove: 'Remove', rows: 'rows',
    ready: 'ready to upload', updating: 'Updating', success: 'Success:', failed: 'Failed:',
    fixError: 'Fix files with problems before uploading.', updated: 'Data updated',
    onlyAdmin: 'Only admins can upload data.',
  }
};

/* ───────────────────────── Util & Tipe ───────────────────────── */

type Row = Record<string, unknown>;
type DbRow = Record<string, string | number | null>;
type Prepared = { rows: DbRow[]; sites: string[] } | { err: string[] };

const pad2 = (n: number | string) => String(n).padStart(2, '0');
const str = (v: unknown) => (v == null ? '' : String(v).trim());
const siteCanon = (x: string) => {
  const f = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SITES.find((v) => f(v) === f(x)) || '';
};

function toIso(v: unknown): string {
  if (v == null || v === '') return '';
  let d: Date | null = null;
  if (v instanceof Date && !isNaN(v.getTime())) d = new Date(v.getTime() + 432e5);
  else if (typeof v === 'number' && v > 20000) d = new Date(Math.round((v - 25569) * 864e5) + 432e5);
  if (d) return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  const t = String(v).trim();
  const a = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const b = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return a ? a[1] + '-' + pad2(a[2]) + '-' + pad2(a[3]) : b ? b[3] + '-' + pad2(b[2]) + '-' + pad2(b[1]) : t;
}

function prepare(k: Kind, raw: Row[], upsite: string): Prepared {
  if (!raw.length) return { err: ['File kosong.'] };
  const miss = REQ[k].filter((c) => !(c in raw[0]));
  if (miss.length) return { err: ['Kolom belum ada: ', miss.join(', ')] };

  const out: DbRow[] = [];
  const sites = new Set<string>();
  for (const r of raw) {
    const n = String(out.length + 2);
    const sv = str(r.site);
    const sg = sv ? siteCanon(sv) : upsite !== 'all' ? upsite : '';
    if (!sg) return { err: sv ? ['Site tidak dikenal di baris ', n, '.'] : ['Kolom site kosong di baris ', n] };
    if (upsite !== 'all' && sg !== upsite) return { err: ['Baris ', n, ' berisi site ', sg, ', berbeda dari Site tujuan.'] };
    sites.add(sg);

    const kode = str(r.kode);
    const gudang = str(r.gudang);

    if (k === 'map') {
      const bagian = str(r.bagian);
      if (!gudang || !bagian) return { err: ['Gudang atau bagian kosong di baris ', n] };
      out.push({ site_code: sg, warehouse_code: gudang, team: bagian });
      continue;
    }
    if (!kode) return { err: ['Kode material kosong di baris ', n] };

    if (k === 'pr') {
      out.push({
        material_code: kode, site_code: sg,
        no_pr: str(r.no_pr), qty_pr: Number(r.qty_pr) || 0, delivery_pr: toIso(r.delivery_pr) || null,
        no_po: str(r.no_po), qty_po: Number(r.qty_po) || 0, delivery_po: toIso(r.delivery_po) || null,
        vendor: str(r.vendor), purchaser: str(r.purchaser),
      });
      continue;
    }
    if (!gudang) return { err: ['Gudang kosong di baris ', n] };
    const qty = Number(k === 'stok' ? r.stok : r.qty);
    if (isNaN(qty)) return { err: ['Ada angka tidak valid di baris ', n] };

    if (k === 'stok') {
      out.push({
        material_code: kode, description: str(r.nama), site_code: sg, warehouse_code: gudang,
        uom: str(r.satuan) || 'PCS', qty,
      });
      continue;
    }

    const bt = toIso(r.bulan);
    const m = /(\d{4})-(\d{1,2})/.exec(bt);
    if (!m || +m[2] < 1 || +m[2] > 12) return { err: ['Format bulan salah di baris ', n, '. Gunakan TTTT-BB.'] };
    const period = m[1] + '-' + pad2(m[2]) + '-01';
    const row: DbRow = { material_code: kode, site_code: sg, warehouse_code: gudang, period, qty };
    if (k === 'fc') row.team = str(r.bagian) || null;
    out.push(row);
  }
  return { rows: out, sites: [...sites] };
}

interface Staged {
  name: string; count: number; raw: Row[]; parseErr: string;
  state: 'staged' | 'uploading' | 'done' | 'failed';
  result: { ok: boolean; n?: number; sites?: string; err?: string } | null;
}
type StagedMap = Record<Kind, Staged | null>;
const EMPTY: StagedMap = { stok: null, fc: null, real: null, pr: null, map: null };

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
.dpr-mon .sel{display:flex;flex-direction:column;font-size:12px;color:var(--mute);gap:4px}
.dpr-mon .tbar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:12px}
.dpr-mon .tag{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;line-height:1.4}
.dpr-mon .tag.ok{color:var(--ok);background:var(--okb)}.dpr-mon .tag.warn{color:var(--warn);background:var(--warnb)}
.dpr-mon .tag.bad{color:var(--bad);background:var(--badb)}.dpr-mon .tag.inf{color:var(--inf);background:var(--infb)}
.dpr-mon .card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px 18px;box-shadow:var(--sh)}
.dpr-mon .up{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
/* Memperbaiki spasi antar paragraf di dalam kartu */
.dpr-mon .up p{margin:0 0 8px;color:var(--mute);font-size:13px;line-height:1.5}
.dpr-mon .up p:last-of-type{margin-bottom:16px}
.dpr-mon .msg{margin-top:6px;font-size:13px}
.dpr-mon .msg .tag{white-space:normal;border-radius:10px}
.dpr-mon .fn{font-size:12px;color:var(--mute);margin:4px 0;word-break:break-all}
.dpr-mon .fn b{color:var(--ink);font-weight:600}
.dpr-mon .lnk{border:0;background:none;padding:0 0 0 6px;color:var(--lnk);cursor:pointer;text-decoration:underline;font-size:inherit}
.dpr-mon .lnk:hover{background:none}
.dpr-mon .sr{position:absolute;width:1px;height:1px;opacity:0}
.dpr-mon .dz{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;padding:22px 14px;border:2px dashed var(--brand);border-radius:12px;cursor:pointer;color:var(--mute);background:transparent;transition:background .2s}
.dpr-mon .dz:hover,.dpr-mon .dz:focus-within{background:color-mix(in srgb,var(--brand) 6%,transparent)}
.dpr-mon .dz.on{background:color-mix(in srgb,var(--brand) 10%,transparent);animation:dprPulse 1.3s ease-in-out infinite}
.dpr-mon .dz svg{color:var(--brand)}
.dpr-mon .dz b{color:var(--ink);font-size:13.5px}
.dpr-mon .dz span{font-size:12.5px}
.dpr-mon .upbar{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:16px}
.dpr-mon .upbar .hintx{font-size:12.5px;color:var(--mute)}
.dpr-mon .pri{background:var(--brand);color:var(--onb);border-color:var(--brand);font-weight:600;padding:9px 20px}
.dpr-mon .pri:hover{background:var(--brand-d);border-color:var(--brand-d)}
.dpr-mon .toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);opacity:0;background:var(--brand);color:var(--onb);padding:10px 18px;border-radius:99px;font-size:13px;pointer-events:none;transition:.25s;z-index:120;box-shadow:0 6px 16px rgba(0,0,0,.18)}
.dpr-mon .toast.on{opacity:1;transform:translate(-50%,0)}
@keyframes dprPulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--brand) 32%,transparent)}50%{box-shadow:0 0 0 8px transparent}}
@keyframes dprFadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.dpr-mon .card,.dpr-mon .tbar{animation:dprFadeUp .4s ease both}
@media(prefers-reduced-motion:reduce){.dpr-mon *{animation:none!important}}
@media(max-width:760px){
 .dpr-mon{padding:14px}
 .dpr-mon .tbar,.dpr-mon .sel{flex-direction:column;align-items:stretch}
 .dpr-mon .sel select,.dpr-mon .pri{min-height:44px}
 .dpr-mon .up{grid-template-columns:1fr}
 .dpr-mon .upbar{flex-direction:column;align-items:stretch}
 .dpr-mon .ttl{font-size:15px}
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

export default function UnggahData() {
  const [lang, setLang] = useState<Lang>('id');
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [upsite, setUpsite] = useState('all');
  const [staged, setStaged] = useState<StagedMap>(EMPTY);
  const [drag, setDrag] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastRef = useRef<number | undefined>(undefined);
  const t = TXT[lang];

  const showToast = (m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastRef.current);
    toastRef.current = window.setTimeout(() => setToastMsg(''), 2600);
  };

  const patch = (k: Kind, p: Partial<Staged>) =>
    setStaged((prev) => ({ ...prev, [k]: prev[k] ? { ...(prev[k] as Staged), ...p } : prev[k] }));

  async function readFile(k: Kind, file: File) {
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const rows: Row[] = XLSX.utils
        .sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
        .map((r) =>
          Object.fromEntries(
            Object.entries(r).map(([a, b]) => {
              const key = a.trim().toLowerCase().replace(/\s+/g, '_');
              return [AL[key] || key, b];
            }),
          ),
        );
      setStaged((p) => ({ ...p, [k]: { name: file.name, count: rows.length, raw: rows, parseErr: '', state: 'staged', result: null } }));
    } catch {
      setStaged((p) => ({ ...p, [k]: { name: file.name, count: 0, raw: [], parseErr: 'File tidak bisa dibaca.', state: 'staged', result: null } }));
    }
  }

  const onDrop = (k: Kind) => (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDrag(null);
    const f = e.dataTransfer.files[0];
    if (f) void readFile(k, f);
  };

  const prepared = useMemo(() => {
    const o = {} as Record<Kind, Prepared | null>;
    KINDS.forEach((k) => {
      const st = staged[k];
      o[k] = st && !st.parseErr && st.state !== 'done' ? prepare(k, st.raw, upsite) : null;
    });
    return o;
  }, [staged, upsite]);

  const pending = (k: Kind) => staged[k]?.state === 'staged' || staged[k]?.state === 'failed';
  const hasErr = (k: Kind) => !!staged[k]?.parseErr || (!!prepared[k] && 'err' in (prepared[k] as Prepared));
  const readyKinds = KINDS.filter((k) => pending(k) && !hasErr(k) && prepared[k]);
  const problemKinds = KINDS.filter((k) => pending(k) && hasErr(k));
  const canUpload = !busy && readyKinds.length > 0 && problemKinds.length === 0;

  async function uploadAll() {
    setBusy(true);
    let ok = 0;
    let fail = 0;
    for (const k of UPLOAD_ORDER) {
      const pr = prepared[k];
      if (!pending(k) || !pr || 'err' in pr) continue;
      patch(k, { state: 'uploading', result: null });
      try {
        // Karena data mungkin dari beberapa site, kita loop per site
        const groupedBySite: Record<string, DbRow[]> = {};
        pr.rows.forEach(r => {
          const site = r.site_code as string;
          if (!groupedBySite[site]) groupedBySite[site] = [];
          groupedBySite[site].push(r);
        });

        for (const [site, rows] of Object.entries(groupedBySite)) {
          let rpcError;
          if (k === 'stok') {
            const res = await supabase.rpc('import_stock', {
              p_site: site,
              p_file: staged[k]?.name || 'upload',
              p_snapshot_date: `${rows[0].period}` || `${new Date().toISOString().slice(0, 7)}-01`,
              p_rows: rows
            });
            rpcError = res.error;
          } else if (k === 'map') {
             console.warn("Fungsi import_team_map belum diimplementasikan.");
          } else {
            const funcName = RPC[k];
            const res = await supabase.rpc(funcName, {
              p_site: site,
              p_file: staged[k]?.name || 'upload',
              p_rows: rows
            });
            rpcError = res.error;
          }
          if (rpcError) throw new Error(rpcError.message);
        }
        
        ok++;
        patch(k, { state: 'done', raw: [], result: { ok: true, n: pr.rows.length, sites: pr.sites.join(', ') } });
      } catch (e) {
        fail++;
        patch(k, { state: 'failed', result: { ok: false, err: e instanceof Error ? e.message : String(e) } });
      }
    }
    if (ok) setUpdatedAt(new Date());
    showToast(fail ? 'Sebagian data gagal diunggah' : 'Data berhasil diperbarui');
    setBusy(false);
  }

  const tagFor = (k: Kind, st: Staged): ReactNode => {
    const pr = prepared[k];
    if (st.state === 'uploading') return <span className="tag inf">Mengunggah…</span>;
    if (st.state === 'done' && st.result?.ok)
      return (
        <span className="tag ok">
          Berhasil: {(st.result.n ?? 0).toLocaleString()} baris untuk site {st.result.sites}.
        </span>
      );
    if (st.state === 'failed' && st.result) return <span className="tag bad">Gagal: {st.result.err}</span>;
    if (st.parseErr) return <span className="tag bad">{st.parseErr}</span>;
    if (pr && 'err' in pr) return <span className="tag bad">{pr.err.join('')}</span>;
    if (pr) return <span className="tag ok">{pr.rows.length.toLocaleString()} baris siap diunggah · {pr.sites.join(', ')}</span>;
    return null;
  };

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

            <div className="tbar">
              <label className="sel">
                {t.site}
                <select aria-label={t.site} value={upsite} onChange={(e) => setUpsite(e.target.value)}>
                  <option value="all">{t.allSites}</option>
                  {SITES.map((x) => (<option key={x} value={x}>{x}</option>))}
                </select>
              </label>
            </div>

            <div className="up">
              {CARDS.map((c) => {
                const st = staged[c.k];
                return (
                  <div className="card" key={c.k}>
                    <h2>{lang === 'id' ? c.titleId : c.titleEn}</h2>
                    <p>{lang === 'id' ? c.colsId : c.colsEn}</p>
                    <p>{lang === 'id' ? c.updId : c.updEn}</p>
                    <label
                      className={`dz${drag === c.k ? ' on' : ''}`}
                      onDragOver={(e) => { e.preventDefault(); setDrag(c.k); }}
                      onDragLeave={() => setDrag(null)}
                      onDrop={onDrop(c.k)}
                    >
                      <input
                        type="file" className="sr" accept=".csv,.xlsx,.xls" aria-label={lang === 'id' ? c.titleId : c.titleEn} disabled={busy}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void readFile(c.k, f);
                        }}
                      />
                      <Upload size={26} />
                      <b>{t.dragDrop}</b>
                      <span>{t.clickToSelect}</span>
                    </label>
                    <div className="msg">
                      {st && (
                        <>
                          <div className="fn">
                            <b>{st.name}</b> · {st.count.toLocaleString()} {t.rows}
                            <button className="lnk" disabled={busy || st.state === 'uploading'} onClick={() => setStaged((p) => ({ ...p, [c.k]: null }))}>
                              {t.remove}
                            </button>
                          </div>
                          {tagFor(c.k, st)}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="upbar">
              <button className="pri" disabled={!canUpload} onClick={() => void uploadAll()}>
                {busy ? t.uploading : t.uploadAll}
              </button>
              {readyKinds.length > 0 && !busy && (
                <span className="hintx">{readyKinds.length} {t.ready}</span>
              )}
              {problemKinds.length > 0 && (
                <span className="hintx">{t.fixError}</span>
              )}
            </div>
            <div className={`toast${toastMsg ? ' on' : ''}`} role="status">{toastMsg}</div>
          </div>
        </div>
      </main>
    </div>
  );
}