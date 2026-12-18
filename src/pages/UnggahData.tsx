// src/pages/UnggahData.tsx
// Dirender di dalam MainLayout (TopBar/Sidebar/toast sudah diurus layout).
import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import * as XLSX from 'xlsx';
import { Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { invalidateDprData } from '../hooks/useDprData';

/* ───────────────────────── Konfigurasi ───────────────────────── */

const SITES = ['Terbanggi', 'Way Kambas', 'PIR1', 'PIR4', 'PIR6', 'PIR7'];
const SITE_CODES: Record<string, string> = {
  Terbanggi: 'TER', 'Way Kambas': 'WK', PIR1: 'PIR1', PIR4: 'PIR4', PIR6: 'PIR6', PIR7: 'PIR7',
};

type Kind = 'stok' | 'fc' | 'real' | 'pr' | 'map';
const KINDS: Kind[] = ['stok', 'fc', 'real', 'pr', 'map'];
const UPLOAD_ORDER: Kind[] = ['map', 'stok', 'fc', 'real', 'pr'];

// Nama data dalam kalimat konfirmasi hapus
const WHAT: Record<Kind, { id: string; en: string }> = {
  stok: { id: 'data stok', en: 'stock data' },
  fc: { id: 'data forecast', en: 'forecast data' },
  real: { id: 'data realisasi', en: 'actual data' },
  pr: { id: 'data pengadaan (PR/PO)', en: 'procurement data (PR/PO)' },
  map: { id: 'pemetaan bagian', en: 'team mapping' },
};

const RPC: Record<Kind, string> = {
  stok: 'import_stock', fc: 'import_forecast', real: 'import_actual',
  pr: 'import_procurement', map: 'import_team_map',
};

const CARDS: { k: Kind; titleId: string; titleEn: string; colsId: string; colsEn: string; updId: string; updEn: string }[] = [
  {
    k: 'stok', titleId: 'Data stok', titleEn: 'Stock Data',
    colsId: 'Kolom: kelompok, kode, nama, site, gudang, satuan, stok.',
    colsEn: 'Columns: group (kelompok), code, name, site, warehouse, uom, stock.',
    updId: 'Memperbarui: Monitoring Stok dan Pemerataan stok.',
    updEn: 'Updates: Stock Monitoring and Stock Balancing.',
  },
  {
    k: 'fc', titleId: 'Data forecast', titleEn: 'Forecast Data',
    colsId: 'Kolom: kelompok, kode, site, gudang, bulan, qty, bagian (opsional).',
    colsEn: 'Columns: group (kelompok), code, site, warehouse, month, qty, team (optional).',
    updId: 'Memperbarui: Monitoring Stok, Pemerataan stok, dan Forecast deviasi.',
    updEn: 'Updates: Stock Monitoring, Stock Balancing, and Forecast Deviation.',
  },
  {
    k: 'real', titleId: 'Data realisasi', titleEn: 'Actual Data',
    colsId: 'Kolom: kelompok, kode, site, gudang, bulan, qty.',
    colsEn: 'Columns: group (kelompok), code, site, warehouse, month, qty.',
    updId: 'Memperbarui: Monitoring Stok dan Forecast deviasi.',
    updEn: 'Updates: Stock Monitoring and Forecast Deviation.',
  },
  {
    k: 'pr', titleId: 'Data pengadaan (PR/PO)', titleEn: 'Procurement Data (PR/PO)',
    colsId: 'Kolom: kelompok, kode, site, no_pr, qty_pr, delivery_pr, no_po, qty_po, delivery_po, vendor, purchaser.',
    colsEn: 'Columns: group (kelompok), code, site, no_pr, qty_pr, delivery_pr, no_po, qty_po, delivery_po, vendor, purchaser.',
    updId: 'Memperbarui: Monitoring Stok.',
    updEn: 'Updates: Stock Monitoring.',
  },
  {
    k: 'map', titleId: 'Data bagian', titleEn: 'Team Data',
    colsId: 'Kolom: kelompok, site, gudang, bagian (pemetaan storage location ke bagian pembuat forecast).',
    colsEn: 'Columns: group (kelompok), site, warehouse, team (mapping of storage location to the team).',
    updId: 'Memperbarui: Forecast deviasi.',
    updEn: 'Updates: Forecast Deviation.',
  },
];

// Alias nama kolom → nama kolom baku
const AL: Record<string, string> = {
  code: 'kode', name: 'nama', warehouse: 'gudang', stock: 'stok', month: 'bulan', pr_no: 'no_pr', po_no: 'no_po',
  team: 'bagian', user: 'bagian', department: 'bagian', commodity: 'bagian', komoditi: 'bagian',
  material: 'kode', material_description: 'nama', unit_of_measure: 'satuan', uom: 'satuan',
  storage_location: 'gudang', sloc: 'gudang', current_stock: 'stok',
  delivery_date_pr: 'delivery_pr', delivery_date_po: 'delivery_po',
  grup: 'kelompok', group: 'kelompok', material_group: 'kelompok', kelompok_material: 'kelompok',
};
const REQ: Record<Kind, string[]> = {
  map: ['kelompok', 'gudang', 'bagian'], pr: ['kelompok', 'kode'], stok: ['kelompok', 'kode', 'nama', 'gudang', 'stok'],
  fc: ['kelompok', 'kode', 'gudang', 'qty'], real: ['kelompok', 'kode', 'gudang', 'qty'],
};

const TXT = {
  id: {
    title: 'Unggah Data',
    info: 'Format CSV atau Excel (.xlsx). Nama kolom harus sama persis. Bulan ditulis dengan format TTTT-BB.',
    site: 'Site Tujuan', allSites: 'Sesuai kolom site di file (wajib diisi)',
    uploadAll: 'Unggah Semua Data', uploading: 'Mengunggah...', dragDrop: 'Tarik dan lepas file di sini',
    clickToSelect: 'atau klik untuk memilih (.csv, .xlsx)', remove: 'Hapus file', rows: 'baris',
    ready: 'siap diunggah', fixError: 'Perbaiki file yang bermasalah sebelum mengunggah.',
    okToast: 'Data berhasil diperbarui', failToast: 'Sebagian data gagal diunggah',
    sending: 'Mengunggah…', failedLabel: 'Gagal', readyRows: 'baris siap diunggah',
    delBtn: 'Hapus semua data', delCancel: 'Batal', delYes: 'Ya, hapus semua', delBusy: 'Menghapus…',
    delAllSites: 'di semua site', delOneSite: 'untuk site ',
    delFailed: 'Gagal menghapus', delToast: 'Data berhasil dihapus',
    grupFromFile: 'Kelompok material ditentukan oleh kolom kelompok di setiap file.',
    grupDel: (g: string) => `Hapus semua data berlaku untuk kelompok: ${g} (ganti lewat pilihan Kelompok material di bagian atas layar).`,
    grupDelNeed: 'Untuk Hapus semua data, pilih kelompok material di bagian atas layar.',
    delAskG: (what: string, scope: string, g: string) => `Hapus SEMUA ${what} ${scope} untuk kelompok ${g}? Tindakan ini tidak bisa dibatalkan. Kelompok lain tidak terpengaruh.`,
    delTypeG: (w: string) => `Ketik ${w} untuk melanjutkan`,
    delDoneG: (n: number, scope: string, g: string) => `Terhapus: ${n.toLocaleString()} baris ${scope}, kelompok ${g}.`,
  },
  en: {
    title: 'Upload Data',
    info: 'CSV or Excel (.xlsx) format. Column names must match exactly. Write months as YYYY-MM.',
    site: 'Target Site', allSites: 'Follow the site column in the file (required)',
    uploadAll: 'Upload All Data', uploading: 'Uploading...', dragDrop: 'Drag and drop a file here',
    clickToSelect: 'or click to choose a file (.csv, .xlsx)', remove: 'Remove file', rows: 'rows',
    ready: 'ready to upload', fixError: 'Fix files with problems before uploading.',
    okToast: 'Data updated successfully', failToast: 'Some data failed to upload',
    sending: 'Uploading…', failedLabel: 'Failed', readyRows: 'rows ready to upload',
    delBtn: 'Delete all data', delCancel: 'Cancel', delYes: 'Yes, delete all', delBusy: 'Deleting…',
    delAllSites: 'at all sites', delOneSite: 'for site ',
    delFailed: 'Delete failed', delToast: 'Data deleted successfully',
    grupFromFile: 'The material group is taken from the group (kelompok) column in each file.',
    grupDel: (g: string) => `Delete all data applies to group: ${g} (change it with the Material group selector at the top of the screen).`,
    grupDelNeed: 'To use Delete all data, choose a material group at the top of the screen.',
    delAskG: (what: string, scope: string, g: string) => `Delete ALL ${what} ${scope} for group ${g}? This cannot be undone. Other groups are not affected.`,
    delTypeG: (w: string) => `Type ${w} to continue`,
    delDoneG: (n: number, scope: string, g: string) => `Deleted: ${n.toLocaleString()} rows ${scope}, group ${g}.`,
  },
};

const GRUP_NAME: Record<string, string> = { packaging: 'Packaging Material', support: 'Support Material' };
// Kata yang diketik untuk hapus massal (semua site) — nama kelompok
const GRUP_WORD: Record<string, string> = { packaging: 'PACKAGING', support: 'SUPPORT' };

// Pesan yang belum ada di kamus bahasa (src/i18n/en.ts); dicek lebih dulu sebelum kamus umum
const MSG_EN: [string, string][] = [
  ['Kode material kosong di baris ', 'Empty material code at row '],
  ['Gudang kosong di baris ', 'Empty warehouse at row '],
  ['File tidak bisa dibaca.', 'The file could not be read.'],
  ['Kolom kelompok kosong di baris ', 'Empty group (kelompok) at row '],
  ['Kelompok tidak dikenal di baris ', 'Unknown group at row '],
];

/* ───────────────────────── Util & Tipe ───────────────────────── */

type Row = Record<string, unknown>;
type DbRow = Record<string, string | number | null>;
type Prepared = { rows: DbRow[]; sites: string[]; grups: string[] } | { err: string[] };

const pad2 = (n: number | string) => String(n).padStart(2, '0');
const str = (v: unknown) => (v == null ? '' : String(v).trim());

// Menerima nama site (Terbanggi) maupun kode site (TER)
const siteCanon = (x: string) => {
  const f = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SITES.find((v) => f(v) === f(x) || f(SITE_CODES[v]) === f(x)) || '';
};

// Kolom kelompok di file: "Packaging Material", "Support Material" (juga "packaging" / "support")
const grupCanon = (x: string): string => {
  const f = x.toLowerCase().replace(/[^a-z]/g, '');
  return f.startsWith('packaging') ? 'packaging' : f.startsWith('support') ? 'support' : '';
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
  const grups = new Set<string>();
  for (const r of raw) {
    const n = String(out.length + 2);
    const sv = str(r.site);
    const sg = sv ? siteCanon(sv) : upsite !== 'all' ? upsite : '';
    if (!sg) return { err: sv ? ['Site tidak dikenal di baris ', n, '.'] : ['Kolom site kosong di baris ', n] };
    if (upsite !== 'all' && sg !== upsite) return { err: ['Baris ', n, ' berisi site ', sg, ', berbeda dari Site tujuan.'] };
    sites.add(sg);

    const kg = str(r.kelompok);
    const gg = grupCanon(kg);
    if (!gg) return { err: kg ? ['Kelompok tidak dikenal di baris ', n, ': ', kg, ' (Packaging Material / Support Material).'] : ['Kolom kelompok kosong di baris ', n] };
    grups.add(gg);

    const kode = str(r.kode);
    const gudang = str(r.gudang);

    if (k === 'map') {
      const bagian = str(r.bagian);
      if (!gudang || !bagian) return { err: ['Gudang atau bagian kosong di baris ', n] };
      out.push({ site_code: sg, grup: gg, warehouse_code: gudang, team: bagian });
      continue;
    }
    if (!kode) return { err: ['Kode material kosong di baris ', n] };

    if (k === 'pr') {
      out.push({
        material: kode, site_code: sg, grup: gg,
        pr_no: str(r.no_pr) || null, pr_qty: Number(r.qty_pr) || 0, pr_delivery: toIso(r.delivery_pr) || null,
        po_no: str(r.no_po) || null, po_qty: Number(r.qty_po) || 0, po_delivery: toIso(r.delivery_po) || null,
        vendor: str(r.vendor) || null, purchaser: str(r.purchaser) || null,
      });
      continue;
    }
    if (!gudang) return { err: ['Gudang kosong di baris ', n] };
    const qty = Number(k === 'stok' ? r.stok : r.qty);
    if (isNaN(qty)) return { err: ['Ada angka tidak valid di baris ', n] };

    if (k === 'stok') {
      out.push({
        material: kode, description: str(r.nama), site_code: sg, grup: gg, warehouse: gudang,
        uom: str(r.satuan) || 'PCS', qty,
      });
      continue;
    }

    const bt = toIso(r.bulan);
    const m = /(\d{4})-(\d{1,2})/.exec(bt);
    if (!m || +m[2] < 1 || +m[2] > 12) return { err: ['Format bulan salah di baris ', n, '. Gunakan TTTT-BB.'] };
    const month = m[1] + '-' + pad2(m[2]) + '-01';
    out.push({ material: kode, site_code: sg, grup: gg, warehouse: gudang, month, qty });
  }
  return { rows: out, sites: [...sites], grups: [...grups] };
}

interface Staged {
  name: string; count: number; raw: Row[]; parseErr: string;
  state: 'staged' | 'uploading' | 'done' | 'failed';
  result: { ok: boolean; n?: number; sites?: string; grups?: string; err?: string } | null;
}
type StagedMap = Record<Kind, Staged | null>;
const EMPTY: StagedMap = { stok: null, fc: null, real: null, pr: null, map: null };

/* ───────────────────────── Halaman ───────────────────────── */

export default function UnggahData() {
  const { lang, tr, toast, refreshUpdated, grup } = useApp();
  const t = TXT[lang];
  const grupOk = grup === 'packaging' || grup === 'support';
  const grupName = grupOk ? GRUP_NAME[grup] : '';
  const msg = (x: string) => {
    if (lang !== 'en') return x;
    const m = MSG_EN.find(([a]) => x.startsWith(a));
    return m ? m[1] + x.slice(m[0].length) : tr(x);
  };

  const [upsite, setUpsite] = useState('all');
  const [staged, setStaged] = useState<StagedMap>(EMPTY);
  const [drag, setDrag] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  // Hapus semua data: kartu yang sedang meminta konfirmasi, kata ketikan, kartu yang sedang menghapus, hasil per kartu
  const [confirmK, setConfirmK] = useState<Kind | null>(null);
  const [typed, setTyped] = useState('');
  const [delBusy, setDelBusy] = useState<Kind | null>(null);
  const [delRes, setDelRes] = useState<Partial<Record<Kind, { ok: boolean; text: string }>>>({});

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
        // Kelompokkan per site, dan ubah nama site (Terbanggi) menjadi kode (TER) untuk database.
        // dan per kelompok (kolom kelompok di file) — satu panggilan per pasangan (site, kelompok).
        const bySite: Record<string, DbRow[]> = {};
        pr.rows.forEach((r) => {
          const code = SITE_CODES[r.site_code as string] ?? (r.site_code as string);
          const { grup: g, ...rest } = r;
          (bySite[code + '|' + String(g)] ||= []).push({ ...rest, site_code: code });
        });

        for (const [key, rows] of Object.entries(bySite)) {
          const [site, g] = key.split('|');
          const args: Record<string, unknown> = {
            p_site: site,
            p_file: staged[k]?.name || 'upload',
            p_rows: rows,
            p_grup: g,
          };
          if (k === 'stok') args.p_snapshot_date = new Date().toISOString().slice(0, 10);
          const { error } = await supabase.rpc(RPC[k], args);
          if (error) throw new Error(error.message);
        }

        ok++;
        patch(k, { state: 'done', raw: [], result: { ok: true, n: pr.rows.length, sites: pr.sites.join(', '), grups: pr.grups.map((x) => GRUP_NAME[x]).join(', ') } });
      } catch (e) {
        fail++;
        patch(k, { state: 'failed', result: { ok: false, err: e instanceof Error ? e.message : String(e) } });
      }
    }
    if (ok) { invalidateDprData(); void refreshUpdated(); }
    toast(fail ? t.failToast : t.okToast);
    setBusy(false);
  }

  // Lingkup hapus mengikuti pilihan Site Tujuan: satu site, atau semua site bila "Sesuai kolom site di file"
  const scopeText = upsite === 'all' ? t.delAllSites : t.delOneSite + upsite;
  const needType = upsite === 'all';
  const typeWord = grupOk ? GRUP_WORD[grup] : '';
  const typedOk = !needType || (typeWord !== '' && typed.trim().toUpperCase() === typeWord);

  function askDelete(k: Kind) {
    setConfirmK(k);
    setTyped('');
    setDelRes((p) => ({ ...p, [k]: undefined }));
  }

  async function deleteAll(k: Kind) {
    if (!grupOk) return;
    setDelBusy(k);
    try {
      const { data, error } = await supabase.rpc('clear_data', {
        p_kind: k,
        p_site: upsite === 'all' ? null : SITE_CODES[upsite],
        p_grup: grup,
      });
      if (error) throw new Error(error.message);
      setDelRes((p) => ({ ...p, [k]: { ok: true, text: t.delDoneG(Number(data) || 0, scopeText, grupName) } }));
      invalidateDprData();
      void refreshUpdated();
      toast(t.delToast);
    } catch (e) {
      setDelRes((p) => ({ ...p, [k]: { ok: false, text: t.delFailed + ': ' + (e instanceof Error ? e.message : String(e)) } }));
    }
    setConfirmK(null);
    setTyped('');
    setDelBusy(null);
  }

  const tagFor = (k: Kind, st: Staged): ReactNode => {
    const pr = prepared[k];
    if (st.state === 'uploading') return <span className="tag inf">{t.sending}</span>;
    if (st.state === 'done' && st.result?.ok)
      return <span className="tag ok">{tr('Berhasil: ')}{(st.result.n ?? 0).toLocaleString()}{tr(' baris')}{tr(' untuk site ')}{st.result.sites} · {st.result.grups}.</span>;
    if (st.state === 'failed' && st.result) return <span className="tag bad">{t.failedLabel}: {st.result.err}</span>;
    if (st.parseErr) return <span className="tag bad">{msg(st.parseErr)}</span>;
    if (pr && 'err' in pr) return <span className="tag bad">{msg(pr.err.join(''))}</span>;
    if (pr) return <span className="tag ok">{pr.rows.length.toLocaleString()} {t.readyRows} · {pr.grups.map((x) => GRUP_NAME[x]).join(', ')} · {pr.sites.join(', ')}</span>;
    return null;
  };

  return (
    <>
      <h2 className="ttl">
        {t.title}
        <span className="info" tabIndex={0} role="button" aria-label={tr('Informasi')}>
          <i>i</i>
          <span className="tip">{t.info}</span>
        </span>
      </h2>

      <div className="msg" style={{ marginBottom: 12 }}>
        <span className="tag inf">{t.grupFromFile}</span>{' '}
        {grupOk ? (
          <span className="hintx">{t.grupDel(grupName)}</span>
        ) : (
          <span className="hintx">{t.grupDelNeed}</span>
        )}
      </div>

      <div className="tbar">
        <label className="sel">
          {t.site}
          <select aria-label={t.site} value={upsite} onChange={(e) => setUpsite(e.target.value)}>
            <option value="all">{t.allSites}</option>
            {SITES.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
      </div>

      <div className="up">
        {CARDS.map((c) => {
          const st = staged[c.k];
          const title = lang === 'id' ? c.titleId : c.titleEn;
          return (
            <div className="card" key={c.k}>
              <h2>{title}</h2>
              <p>{lang === 'id' ? c.colsId : c.colsEn}</p>
              <p>{lang === 'id' ? c.updId : c.updEn}</p>
              <label
                className={`dz${drag === c.k ? ' on' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDrag(c.k); }}
                onDragLeave={() => setDrag(null)}
                onDrop={onDrop(c.k)}
              >
                <input
                  type="file" className="sr" accept=".csv,.xlsx,.xls" aria-label={title} disabled={busy}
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
                      <button className="lnk" disabled={busy || st.state === 'uploading'}
                              onClick={() => setStaged((p) => ({ ...p, [c.k]: null }))}>
                        {t.remove}
                      </button>
                    </div>
                    {tagFor(c.k, st)}
                  </>
                )}
              </div>

              <div className="msg">
                {delRes[c.k] && (
                  <span className={`tag ${delRes[c.k]?.ok ? 'ok' : 'bad'}`}>{delRes[c.k]?.text}</span>
                )}
                {confirmK === c.k ? (
                  <div role="alertdialog" aria-label={t.delBtn}>
                    <p style={{ margin: '8px 0', fontWeight: 600 }}>
                      {t.delAskG(lang === 'id' ? WHAT[c.k].id : WHAT[c.k].en, scopeText, grupName)}
                    </p>
                    {needType && (
                      <input
                        type="text" value={typed} autoComplete="off" placeholder={t.delTypeG(typeWord)} aria-label={t.delTypeG(typeWord)}
                        onChange={(e) => setTyped(e.target.value)}
                        style={{ display: 'block', margin: '0 0 8px', padding: '6px 8px', width: '100%', boxSizing: 'border-box' }}
                      />
                    )}
                    <button
                      className="lnk" style={{ color: 'var(--bad)', fontWeight: 600, marginRight: 12 }}
                      disabled={delBusy !== null || !typedOk} onClick={() => void deleteAll(c.k)}
                    >
                      {delBusy === c.k ? t.delBusy : t.delYes}
                    </button>
                    <button className="lnk" disabled={delBusy !== null} onClick={() => { setConfirmK(null); setTyped(''); }}>
                      {t.delCancel}
                    </button>
                  </div>
                ) : (
                  <button
                    className="lnk" style={{ color: 'var(--bad)', marginTop: 6 }}
                    disabled={!grupOk || busy || delBusy !== null} onClick={() => askDelete(c.k)}
                  >
                    {t.delBtn}
                  </button>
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
        {readyKinds.length > 0 && !busy && <span className="hintx">{readyKinds.length} {t.ready}</span>}
        {problemKinds.length > 0 && <span className="hintx">{t.fixError}</span>}
      </div>
    </>
  );
}
