// src/pages/MonitoringStok.tsx
// Monitoring Stok sama dengan prototipe: pilih Site, rentang periode forecast, pencarian, filter kondisi,
// dan tabel 20 kolom yang bisa diurutkan. Dirender di dalam MainLayout.
// Data dari useDprData(); semua hitungan dari src/lib/dpr (calcMonitoring).
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { useDprData } from '../hooks/useDprData';
import { setFilters, useFilters } from '../hooks/useFilters';
import { PageTitle, PeriodRange, SiteBar } from '../components/PageParts';
import ExportExcel, { dOnly, isoD } from '../components/ExportExcel';
import { calcMonitoring, forecastPeriod, formatDate, formatIsoDate, periodLabel } from '../lib/dpr';
import type { ForecastStatus, Lang, MonRow, StockLevel } from '../lib/dpr';

/* ───────────────────────── Teks tambahan (di luar kamus prototipe) ───────────────────────── */

const TXT: Record<Lang, Record<string, string>> = {
  id: { loading: 'Memuat data…', failed: 'Data gagal dimuat: ', retry: 'Coba lagi', empty: 'Belum ada data stok. Unggah data lewat menu Unggah Data (khusus admin).' },
  en: { loading: 'Loading data…', failed: 'Failed to load data: ', retry: 'Try again', empty: 'No stock data yet. Upload data from the Upload data menu (admin only).' },
};

const INFO = [
  'Pilih Site untuk membagi area: Semua site menampilkan data gabungan seluruh site, sedangkan satu site hanya menampilkan data site tersebut. Setiap baris adalah satu material (gabungan seluruh gudang atau storage location pada site yang dipilih), dan Kondisi Stok dihitung dari angka gabungan itu.',
  'Rentang periode forecast menentukan bulan yang dihitung pada kolom Forecast dan Realisasi. Hanya bulan yang tercakup penuh oleh rentang tanggal yang dihitung (misalnya 01 November 2026 s.d 31 Desember 2026 untuk Nov 2026 - Des 2026), dan angkanya diakumulasi. Dashboard ikut menyesuaikan.',
  'Safety Stok = Forecast per bulan dibagi 2 (jika periode lebih dari 1 bulan, memakai rata-rata Forecast per bulan). Forecast (Hari) = total Forecast periode dibagi jumlah hari dalam periode.',
  'Sisa Forecast = Forecast periode dikurangi Realisasi periode.',
  'Laju pemakaian per hari = nilai yang lebih besar antara Forecast (Hari) dan rata-rata Realisasi per hari sejak awal periode sampai hari ini.',
  'Estimasi Habis = tanggal hari ini + (Stok Saat Ini dibagi laju pemakaian per hari). Estimasi Safety = tanggal hari ini + ((Stok Saat Ini dikurangi Safety Stok) dibagi laju pemakaian per hari), atau Sudah di bawah jika stok sudah di bawah Safety Stok. Tgl Kedatangan PR dan PO hanya informasi dan tidak dipakai dalam perhitungan.',
  'Kondisi Stok: Aman jika Stok Saat Ini di atas Safety Stok + Sisa Forecast, Waspada jika sama (selisih maksimal 5%), Kritis jika di bawahnya.',
  'Status Forecast: No Plan (tidak ada forecast), Excess Forecast (Realisasi melebihi forecast), Near Limit (Realisasi sudah 90% atau lebih dari forecast), No Movement (belum ada realisasi), On Track (laju realisasi minimal 80% dari rencana sampai hari ini), Below Plan (laju realisasi di bawah itu).',
  'Kolom No. PR sampai Purchaser diisi dari Data pengadaan di sheet Unggah data. Data di sheet ini menjadi sumber Dashboard.',
  'Warna Estimasi Habis dan Estimasi Safety: merah jika 7 hari atau kurang, kuning jika 8 sampai 14 hari, hijau jika lebih dari 14 hari.',
];

const SFC: Record<ForecastStatus, string> = {
  'No Plan': 'mut', 'Excess Forecast': 'bad', 'Near Limit': 'warn', 'No Movement': 'mut', 'On Track': 'ok', 'Below Plan': 'inf',
};
const LV_TAG: Record<StockLevel, string> = { aman: 'ok', waspada: 'warn', kritis: 'bad' };
const LV_TXT: Record<StockLevel, string> = { aman: 'Aman', waspada: 'Waspada', kritis: 'Kritis' };

/** Kunci urut tiap kolom (SK di prototipe). Urutan sama dengan header. */
type SortVal = string | number;
const SK: ((x: MonRow) => SortVal)[] = [
  (x) => x.k,
  (x) => x.nama,
  (x) => x.uom,
  (x) => x.stok,
  (x) => x.safety,
  (x) => x.fb,
  (x) => x.fh,
  (x) => x.real,
  (x) => x.sisa,
  (x) => (x.hab ? +x.hab : 9e15),
  (x) => (x.hs === 'below' ? -1 : x.hs ? +x.hs : 9e15),
  (x) => x.pw.no_pr,
  (x) => x.pw.qty_pr,
  (x) => x.pw.d_pr || '~',
  (x) => x.pw.no_po,
  (x) => x.pw.qty_po,
  (x) => x.pw.d_po || '~',
  (x) => x.pw.vendor,
  (x) => x.pw.purchaser,
  (x) => (x.lv === 'kritis' ? 0 : x.lv === 'waspada' ? 1 : 2),
  (x) => x.sf,
];

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
  </svg>
);

const dayTag = (days: number) => (days <= 7 ? 'bad' : days <= 14 ? 'warn' : 'ok');

/* ───────────────────────── Halaman ───────────────────────── */

export default function MonitoringStok() {
  const { lang, tr } = useApp();
  const { data, now, loading, error, reload } = useDprData();
  const [f] = useFilters();
  const T = TXT[lang];
  const locale = lang === 'en' ? 'en-US' : 'id-ID';

  // Pencarian, filter kondisi, dan urutan khusus halaman ini (kembali ke awal saat halaman ditinggalkan)
  const [q, setQ] = useState('');
  const [lvFilter, setLvFilter] = useState<'all' | StockLevel>('all');
  const [sort, setSort] = useState<[number, number]>([-1, 1]);

  const P = useMemo(() => forecastPeriod(data, now, f.mpf || undefined, f.mpt || undefined), [data, now, f.mpf, f.mpt]);
  const rows0 = useMemo(() => calcMonitoring(data, f.site, P.os, now), [data, f.site, P.os, now]);

  const fmt = (n: number) => Math.round(n).toLocaleString(locale);
  const fmt1 = (n: number) => (+n).toLocaleString(locale, { maximumFractionDigits: 1 });
  const nz = (v: number) => (v ? fmt(v) : '-');

  const title = <PageTitle title={tr('Monitoring Stok')} info={INFO.map((p) => tr(p))} />;

  if (loading && !data.stok.length) return <>{title}<p className="sub">{T.loading}</p></>;
  if (error) {
    return (
      <>
        {title}
        <p className="note">{T.failed}{error}</p>
        <button onClick={reload}>{T.retry}</button>
      </>
    );
  }
  if (!data.stok.length) return <>{title}<SiteBar sites={data.sites} /><p className="sub">{T.empty}</p></>;

  const lvCount = (l: StockLevel) => rows0.filter((x) => x.lv === l).length;
  const qq = q.trim().toLowerCase();
  const rows = rows0.filter(
    (x) =>
      (lvFilter === 'all' || x.lv === lvFilter) &&
      (!qq || [x.nama, x.k, x.pw.no_pr, x.pw.no_po, x.pw.vendor, x.pw.purchaser].join(' ').toLowerCase().includes(qq)),
  );
  if (sort[0] >= 0) {
    const key = SK[sort[0]];
    rows.sort((a, b) => {
      const x = key(a), y = key(b);
      return (x > y ? 1 : x < y ? -1 : 0) * sort[1];
    });
  }

  const pl = periodLabel(P.os, now, lang);
  const H = [
    'Material', tr('Deskripsi Material'), tr('Satuan'), tr('Stok Saat Ini'), tr('Safety Stok'),
    'Forecast ' + pl, tr('Forecast (Hari)'), tr('Realisasi') + ' ' + pl, tr('Sisa Forecast'),
    tr('Estimasi Habis'), tr('Estimasi Safety'), tr('No. PR'), 'Qty PR', tr('Tgl Kedatangan PR'),
    tr('No. PO'), 'Qty PO', tr('Tgl Kedatangan PO'), 'Vendor', 'Purchaser', tr('Kondisi Stok'), tr('Status Forecast'),
  ];
  const onSort = (i: number) => setSort(sort[0] === i ? [i, -sort[1]] : [i, 1]);
  const days = (d: Date) => Math.ceil((d.getTime() - now.getTime()) / 864e5);

  const cell = (x: MonRow): ReactNode[] => {
    const p = x.pw;
    return [
      x.k, x.nama, x.uom, fmt(x.stok), fmt(x.safety), fmt(x.fb), fmt1(x.fh), fmt(x.real),
      x.sisa < 0 ? <span style={{ color: 'var(--bad)' }}>{fmt(x.sisa)}</span> : fmt(x.sisa),
      x.hab ? <span className={`tag ${dayTag(days(x.hab))}`}>{formatDate(x.hab, lang)}</span> : '-',
      x.hs === 'below'
        ? <span className="tag bad">{tr('Sudah di bawah')}</span>
        : x.hs
          ? <span className={`tag ${dayTag(days(x.hs))}`}>{formatDate(x.hs, lang)}</span>
          : '-',
      p.no_pr || '-', nz(p.qty_pr), formatIsoDate(p.d_pr, lang),
      p.no_po || '-', nz(p.qty_po), formatIsoDate(p.d_po, lang),
      p.vendor || '-', p.purchaser || '-',
      <span className={`tag ${LV_TAG[x.lv]}`}>{tr(LV_TXT[x.lv])}</span>,
      <span className={`tag ${SFC[x.sf]}`}>{x.sf}</span>,
    ];
  };

  return (
    <>
      {title}
      {P.err ? <p className="note">{tr(P.err + ' Tabel menampilkan bulan berjalan.')}</p> : null}
      <SiteBar sites={data.sites} />

      <div className="tbar">
        <div className="sbar">
          <SearchIcon />
          <input type="text" value={q} placeholder={tr('Cari material, No. PR, No. PO, vendor…')} aria-label={tr('Cari')}
                 onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Filter" value={lvFilter} onChange={(e) => setLvFilter(e.target.value as 'all' | StockLevel)}>
            <option value="all">{tr('Semua kondisi')} ({rows0.length})</option>
            <option value="aman">{tr('Aman')} ({lvCount('aman')})</option>
            <option value="waspada">{tr('Waspada')} ({lvCount('waspada')})</option>
            <option value="kritis">{tr('Kritis')} ({lvCount('kritis')})</option>
          </select>
        </div>
        <PeriodRange label={tr('Rentang periode forecast')} from={P.f} to={P.t}
                     onFrom={(v) => setFilters({ mpf: v })} onTo={(v) => setFilters({ mpt: v })} />
        <ExportExcel spec={() => {
          const siteName = data.sites.find((s) => s.code === f.site)?.name || f.site;
          return {
            name: 'Monitoring Stok', file: 'Monitoring-Stok', H, siteName,
            meta: [['Site', f.site === 'all' ? 'Semua site' : siteName], ['Periode forecast', pl]],
            R: rows.map((x) => [
              x.k, x.nama, x.uom, x.stok, +x.safety.toFixed(2), x.fb, +x.fh.toFixed(2), x.real, x.sisa,
              x.hab ? dOnly(x.hab) : '', x.hs === 'below' ? tr('Sudah di bawah') : x.hs ? dOnly(x.hs) : '',
              x.pw.no_pr, x.pw.qty_pr || '', isoD(x.pw.d_pr), x.pw.no_po, x.pw.qty_po || '', isoD(x.pw.d_po),
              x.pw.vendor, x.pw.purchaser, tr(LV_TXT[x.lv]), x.sf,
            ]),
          };
        }} />
      </div>

      <div className="hint">{tr('Geser ke samping untuk melihat kolom lainnya')}</div>
      <div className="wrap">
        <table className="mon">
          <thead>
            <tr>
              {H.map((h, i) => (
                <th key={i}>
                  <button className="sh" onClick={() => onSort(i)}>{h}{sort[0] === i ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.k}>
                {cell(x).map((c, i) => <td key={i}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length ? null : <p className="sub">{tr('Tidak ada data yang cocok.')}</p>}
    </>
  );
}
