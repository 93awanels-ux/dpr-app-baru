// src/pages/PemerataanStok.tsx
// Pemerataan Stok antar gudang, sama dengan prototipe. Dirender di dalam MainLayout.
// Data dari useDprData(); hitungan dari src/lib/dpr (calcBalance).
import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useDprData } from '../hooks/useDprData';
import { setFilters, useFilters } from '../hooks/useFilters';
import { PageTitle, PeriodRange, SiteBar } from '../components/PageParts';
import ExportExcel from '../components/ExportExcel';
import { calcBalance, forecastPeriod, periodLabel } from '../lib/dpr';
import type { BalanceRow, BalanceStatus, Lang } from '../lib/dpr';

const TXT: Record<Lang, Record<string, string>> = {
  id: { loading: 'Memuat data…', failed: 'Data gagal dimuat: ', retry: 'Coba lagi', empty: 'Belum ada data stok. Unggah data lewat menu Unggah Data (khusus admin).' },
  en: { loading: 'Loading data…', failed: 'Failed to load data: ', retry: 'Try again', empty: 'No stock data yet. Upload data from the Upload data menu (admin only).' },
};

const INFO = [
  "Setiap baris adalah satu material di satu gudang (lokasi penyimpanan). Saran Kirim hanya muncul jika ada gudang defisit di site yang sama.",
  "Rentang periode forecast menentukan bulan pada kolom Forecast dan Realisasi (hanya bulan yang tercakup penuh oleh rentang tanggal, dan angkanya diakumulasi). Pilihan periode sama dengan di sheet Monitoring Stok.",
  "Sisa Forecast = Forecast dikurangi Realisasi. Cakupan Stok = Stok Saat Ini dibagi Sisa Forecast (dalam bulan).",
  "Stok Ideal = kebutuhan gudang yang masih harus dipenuhi, yaitu Sisa Forecast. Selisih = Stok Saat Ini dikurangi Stok Ideal.",
  "Status Stok: Surplus jika Selisih lebih dari 0, Seimbang jika Selisih sama dengan 0, Defisit jika Selisih kurang dari 0. Warna: hijau untuk Surplus, kuning untuk Seimbang, merah untuk Defisit.",
];

const TAG: Record<BalanceStatus, string> = { Surplus: 'ok', Seimbang: 'yel', Defisit: 'bad' };

export default function PemerataanStok() {
  const { lang, tr } = useApp();
  const { data, now, loading, error, reload } = useDprData();
  const [f] = useFilters();
  const T = TXT[lang];
  const locale = lang === 'en' ? 'en-US' : 'id-ID';

  // Pencarian dan filter status khusus halaman ini
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | BalanceStatus>('all');

  const P = useMemo(() => forecastPeriod(data, now, f.mpf || undefined, f.mpt || undefined), [data, now, f.mpf, f.mpt]);
  const all = useMemo(() => calcBalance(data, f.site, P.os), [data, f.site, P.os]);

  const fmt = (n: number) => Math.round(n).toLocaleString(locale);
  const title = <PageTitle title={tr('Pemerataan stok antar gudang')} info={INFO.map((p) => tr(p))} />;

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

  const siteName = (code: string) => data.sites.find((s) => s.code === code)?.name || code;
  const count = (s: BalanceStatus) => all.filter((x) => x.status === s).length;
  const qq = q.trim().toLowerCase();
  const rows = all.filter(
    (x) =>
      (status === 'all' || x.status === status) &&
      (!qq || [x.kode, x.nama, x.gudangNama, f.site === 'all' ? siteName(x.site) : ''].join(' ').toLowerCase().includes(qq)),
  );

  const pl = periodLabel(P.os, now, lang);
  const H = [
    'Material', tr('Deskripsi Material'), tr('Satuan'), tr('Lokasi Penyimpanan'), tr('Stok Saat Ini'),
    'Forecast ' + pl, tr('Realisasi') + ' ' + pl, tr('Sisa Forecast'), tr('Cakupan Stok'), tr('Stok Ideal'),
    tr('Selisih'), tr('Status Stok'), tr('Saran'),
  ];
  const saran = (x: BalanceRow) =>
    x.saran.aksi === 'none' ? '-' : tr(`${x.saran.aksi === 'terima' ? 'Terima' : 'Kirim'} ${fmt(x.saran.qty)} unit`);

  return (
    <>
      {title}
      {P.err ? <p className="note">{tr(P.err + ' Tabel menampilkan bulan berjalan.')}</p> : null}
      <SiteBar sites={data.sites} />

      <div className="tbar">
        <div className="sbar">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
               strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input type="text" value={q} placeholder={tr('Cari material, gudang…')} aria-label={tr('Cari')}
                 onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Filter" value={status} onChange={(e) => setStatus(e.target.value as 'all' | BalanceStatus)}>
            <option value="all">{tr('Semua status')} ({all.length})</option>
            {(['Defisit', 'Surplus', 'Seimbang'] as const).map((s) => (
              <option key={s} value={s}>{tr(s)} ({count(s)})</option>
            ))}
          </select>
        </div>
        <PeriodRange label={tr('Rentang periode forecast')} from={P.f} to={P.t}
                     onFrom={(v) => setFilters({ mpf: v })} onTo={(v) => setFilters({ mpt: v })} />
        <ExportExcel spec={() => ({
          name: 'Pemerataan Stok', file: 'Pemerataan-Stok', siteName: siteName(f.site),
          H: [...H.slice(0, 3), 'Site', ...H.slice(3)],
          meta: [['Site', f.site === 'all' ? 'Semua site' : siteName(f.site)], ['Periode forecast', pl]],
          R: rows.map((x) => [
            x.kode, x.nama, x.uom, siteName(x.site), x.gudangNama, x.stok, x.fb, x.re, x.sisa,
            x.cover ?? '', x.ideal, x.d, tr(x.status), saran(x),
          ]),
        })} />
      </div>

      <div className="hint">{tr('Geser ke samping untuk melihat kolom lainnya')}</div>
      <div className="wrap">
        <table className="pm">
          <thead>
            <tr>{H.map((h, i) => <th key={i}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={`${x.kode}|${x.site}|${x.gudang}`}>
                <td>{x.kode}</td>
                <td>{x.nama}</td>
                <td>{x.uom}</td>
                <td>
                  {x.gudangNama}
                  {f.site === 'all' && <><br /><small style={{ color: 'var(--mute)' }}>{siteName(x.site)}</small></>}
                </td>
                <td>{fmt(x.stok)}</td>
                <td>{fmt(x.fb)}</td>
                <td>{fmt(x.re)}</td>
                <td>{x.sisa < 0 ? <span style={{ color: 'var(--bad)' }}>{fmt(x.sisa)}</span> : fmt(x.sisa)}</td>
                <td>{x.sisa > 0 ? (x.stok / x.sisa).toFixed(1) + (lang === 'en' ? ' mo' : ' bln') : '-'}</td>
                <td>{fmt(x.ideal)}</td>
                <td>{(x.d > 0 ? '+' : '') + fmt(x.d)}</td>
                <td><span className={`tag ${TAG[x.status]}`}>{tr(x.status)}</span></td>
                <td>{saran(x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length ? null : <p className="sub">{tr('Tidak ada data yang cocok.')}</p>}
    </>
  );
}
