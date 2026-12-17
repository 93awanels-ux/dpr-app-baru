// src/pages/ForecastDeviasi.tsx
// Akurasi forecast, sama dengan prototipe. Dirender di dalam MainLayout.
// Data dari useDprData(); hitungan dari src/lib/dpr (deviationPeriod, accDetail).
import { useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useDprData } from '../hooks/useDprData';
import { setFilters, useFilters } from '../hooks/useFilters';
import { PageTitle, PeriodRange, SiteBar } from '../components/PageParts';
import ExportExcel from '../components/ExportExcel';
import { accDetail, BAGIAN_UNKNOWN, deviationPeriod, listBagian, monthLabel, periodLabel } from '../lib/dpr';
import type { Lang } from '../lib/dpr';

const TXT: Record<Lang, Record<string, string>> = {
  id: { loading: 'Memuat data…', failed: 'Data gagal dimuat: ', retry: 'Coba lagi' },
  en: { loading: 'Loading data…', failed: 'Failed to load data: ', retry: 'Try again' },
};

const sum = (a: number[]) => a.reduce((t, x) => t + x, 0);
const mean = (a: number[]) => (a.length ? sum(a) / a.length : null);

export default function ForecastDeviasi() {
  const { lang, tr } = useApp();
  const { data, now, loading, error, reload } = useDprData();
  const [f] = useFilters();
  const T = TXT[lang];
  const locale = lang === 'en' ? 'en-US' : 'id-ID';

  const bagianList = useMemo(() => listBagian(data, f.site), [data, f.site]);
  const bagian = f.bagian !== 'all' && bagianList.includes(f.bagian) ? f.bagian : 'all';
  useEffect(() => {
    if (data.fc.length && bagian !== f.bagian) setFilters({ bagian });
  }, [data, bagian, f.bagian]);

  const P = useMemo(() => deviationPeriod(data, now, f.pf || undefined, f.pt || undefined), [data, now, f.pf, f.pt]);
  const D = useMemo(() => accDetail(data, f.site, bagian, now, P.os, lang), [data, f.site, bagian, now, P.os, lang]);

  const n = D.mon.length;
  const ml = (o: number) => monthLabel(o, now, lang);
  const pl = periodLabel(P.os, now, lang);
  const range = n ? ml(P.os[0]) + (n > 1 ? ' sampai ' + ml(P.os[n - 1]) : '') : '-';
  const title = (
    <PageTitle
      title={tr('Akurasi forecast')}
      info={[tr(`Periode terpilih: ${range}. Ini detail dari grafik Akurasi rencana vs realisasi di slide Dashboard, yang selalu menampilkan 6 bulan terakhir; dengan periode 6 bulan terakhir, baris Total / rata-rata sama dengan grafik tersebut. Akurasi bulanan = 100% dikurangi selisih absolut forecast dan realisasi, dibagi realisasi. Bagian pembuat forecast ditentukan dari storage location (gudang) tempat rencana dan pemakaian dibuat.`)]}
    />
  );

  if (loading && !data.fc.length) return <>{title}<p className="sub">{T.loading}</p></>;
  if (error) {
    return (
      <>
        {title}
        <p className="note">{T.failed}{error}</p>
        <button onClick={reload}>{T.retry}</button>
      </>
    );
  }

  const fmt = (v: number) => Math.round(v).toLocaleString(locale);
  // Deviasi hanya membandingkan bulan yang sudah punya realisasi
  const ci = D.cmp.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  const nc = ci.length;
  const cs = (a: number[]) => sum(ci.map((i) => a[i]));
  const dev = (fa: number[], ra: number[]): [string, string] => {
    if (!nc) return ['-', '-'];
    const fc = cs(fa);
    const e = cs(ra) - fc;
    const p = fc ? (e / fc) * 100 : 0;
    return [(e > 0 ? '+' : '') + fmt(e), (p > 0 ? '+' : '') + p.toFixed(1) + '%'];
  };
  const tag = (a: number | null) =>
    a === null ? '-' : <span className={`tag ${a > 0.95 ? 'ok' : a >= 0.9 ? 'warn' : 'bad'}`}>{(a * 100).toFixed(1)}%</span>;

  const mf = D.mon.map((m) => m.fc);
  const mr = D.mon.map((m) => m.re);
  const total = dev(mf, mr);
  const par = P.os.includes(0) && now.getDate() < new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const notes = [
    P.err,
    par ? `Bulan berjalan (${ml(0)}): forecast dihitung proporsional sampai tanggal ${now.getDate()}, sesuai realisasi yang tercatat sampai hari ini.` : '',
    n && nc < n
      ? nc
        ? `Deviasi dan Akurasi hanya membandingkan bulan yang sudah memiliki realisasi (${periodLabel(ci.map((i) => P.os[i]), now, lang)}), sedangkan Forecast mencakup seluruh rentang.`
        : 'Belum ada bulan dengan realisasi pada rentang ini.'
      : '',
  ].filter(Boolean);
  const H = ['Material', tr('Deskripsi Material'), tr('Satuan'), 'Forecast ' + pl, tr('Realisasi') + ' ' + pl, tr('Deviasi'), tr('Deviasi (%)'), tr('Akurasi')];

  return (
    <>
      {title}
      <SiteBar sites={data.sites} />
      <div className="ctl" style={{ marginBottom: 10 }}>
        <PeriodRange label={tr('Rentang periode')} from={P.f} to={P.t}
                     onFrom={(v) => setFilters({ pf: v })} onTo={(v) => setFilters({ pt: v })} />
        <label className="sel">{tr('Bagian / user pembuat forecast')}
          <select id="bag" value={bagian} onChange={(e) => setFilters({ bagian: e.target.value })}>
            <option value="all">{tr('Semua bagian')}</option>
            {bagianList.map((b) => <option key={b} value={b}>{b === BAGIAN_UNKNOWN ? tr(b) : b}</option>)}
          </select>
        </label>
        <ExportExcel spec={() => {
          const siteName = data.sites.find((s) => s.code === f.site)?.name || f.site;
          const num = (fa: number[], ra: number[]) => {
            if (!nc) return ['', ''];
            const a = cs(fa), e = cs(ra) - a;
            return [e, a ? +((e / a) * 100).toFixed(2) : 0];
          };
          const pct = (a: number | null) => (a === null ? '' : +(a * 100).toFixed(2));
          const R = D.items.map((x) => [
            x.k, x.nama, x.uom, sum(x.fc), sum(x.re), ...num(x.fc, x.re),
            pct(mean(x.ac.filter((v): v is number => v !== null))),
          ]);
          if (n) R.push([tr('Total / rata-rata'), '', '', sum(mf), sum(mr), ...num(mf, mr),
            pct(mean(D.mon.filter((m) => m.has).map((m) => m.acc)))]);
          return {
            name: 'Forecast Deviasi', file: 'Forecast-Deviasi', siteName, R,
            H: [...H.slice(0, 7), tr('Akurasi (%)')],
            meta: [['Site', f.site === 'all' ? 'Semua site' : siteName],
                   ['Bagian', bagian === 'all' ? 'Semua bagian' : bagian], ['Periode forecast', pl]],
          };
        }} />
      </div>
      {notes.map((t) => <p className="note" key={t}>{tr(t)}</p>)}

      {n ? (
        <>
          <div className="hint">{tr('Geser ke samping untuk melihat kolom lainnya')}</div>
          <div className="wrap">
            <table className="fd">
              <thead><tr>{H.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>
                {D.items.map((x) => {
                  const e = dev(x.fc, x.re);
                  return (
                    <tr key={x.k}>
                      <td>{x.k}</td><td>{x.nama}</td><td>{x.uom}</td>
                      <td>{fmt(sum(x.fc))}</td><td>{fmt(sum(x.re))}</td>
                      <td>{e[0]}</td><td>{e[1]}</td>
                      <td>{tag(mean(x.ac.filter((v): v is number => v !== null)))}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td><b>{tr('Total / rata-rata')}</b></td><td /><td />
                  <td><b>{fmt(sum(mf))}</b></td><td><b>{fmt(sum(mr))}</b></td>
                  <td><b>{total[0]}</b></td><td><b>{total[1]}</b></td>
                  <td><b>{tag(mean(D.mon.filter((m) => m.has).map((m) => m.acc)))}</b></td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </>
  );
}
