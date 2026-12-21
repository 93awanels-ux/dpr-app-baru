// src/pages/Dashboard.tsx
// Dashboard sama dengan prototipe: banner, 5 kartu ringkasan, donat status stok, batang kondisi kritis,
// barang paling mendesak, serta kartu akurasi (batang forecast vs realisasi + garis akurasi).
// Dirender di dalam MainLayout; data dari useDprData(); semua hitungan dari src/lib/dpr.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useDprData } from '../hooks/useDprData';
import { setFilters, sortSites, useFilters } from '../hooks/useFilters';
import {
  BAGIAN_UNKNOWN,
  STAGES,
  accDetail,
  calcMonitoring,
  countLevels,
  forecastPeriod,
  formatDate,
  listBagian,
  monthLabel,
  mostUrgent,
  prLines,
  periodLabel,
  sum,
} from '../lib/dpr';
import ExportDashboard from '../components/ExportDashboard';
import type { AccMonth, Lang, MonRow, PrStage } from '../lib/dpr';

/* ───────────────────────── Teks tambahan (di luar kamus prototipe) ───────────────────────── */

const TXT: Record<Lang, Record<string, string>> = {
  id: {
    loading: 'Memuat data…',
    failed: 'Data gagal dimuat: ',
    retry: 'Coba lagi',
    emptyTitle: 'Belum ada data stok',
    emptyBody: 'Unggah data stok, forecast, dan realisasi lewat menu Unggah Data (khusus admin).',
    line: 'line',
    lines: 'line',
  },
  en: {
    loading: 'Loading data…',
    failed: 'Failed to load data: ',
    retry: 'Try again',
    emptyTitle: 'No stock data yet',
    emptyBody: 'Upload stock, forecast, and actual data from the Upload data menu (admin only).',
    line: 'line',
    lines: 'lines',
  },
};

/* ───────────────────────── Ikon (sama dengan IC di prototipe) ───────────────────────── */

const sv = (path: ReactNode, w = 22) => (
  <svg viewBox="0 0 24 24" width={w} height={w} fill="none" stroke="currentColor" strokeWidth="2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
);
const IC = {
  ok: sv(<><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>),
  warn: sv(<><path d="M12 4 2.5 20h19z" /><path d="M12 10v4M12 17v.5" /></>),
  crit: sv(<><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M12 8v5M12 16v.5" /></>),
  target: sv(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
  box: sv(<><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>),
};

/* ───────────────────────── Komponen kecil ───────────────────────── */

/** Angka yang naik dari 0 (countUp di prototipe, 800 ms; tanpa animasi bila pengguna meminta gerak dikurangi). */
function CountUp({ value, digits = 0, suffix = '', locale }: { value: number; digits?: number; suffix?: string; locale: string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 800);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const text = digits ? shown.toFixed(digits) : Math.round(shown).toLocaleString(locale);
  return <b className="cnt">{text}{suffix}</b>;
}

function Kpi({ cls, icon, value, label, digits, suffix, locale }: {
  cls: string; icon: ReactNode; value: number; label: string; digits?: number; suffix?: string; locale: string;
}) {
  return (
    <div className={`card kpi ${cls}`}>
      <i className="ic">{icon}</i>
      <div>
        <CountUp value={value} digits={digits} suffix={suffix} locale={locale} />
        <span>{label}</span>
      </div>
    </div>
  );
}

function Src({ label, to, tr }: { label: string; to: string; tr: (s: string) => string }) {
  const navigate = useNavigate();
  return (
    <p className="src">{tr('Sumber data: ')}<button className="lnk" onClick={() => navigate(to)}>{tr(label)}</button></p>
  );
}

/* ───────────────────────── Grafik SVG (port dari donut, critbars, bars, accline) ───────────────────────── */

function Donut({ a, w, k, pct, lang, tr }: { a: number; w: number; k: number; pct: number; lang: Lang; tr: (s: string) => string }) {
  const t = a + w + k || 1;
  const C = 2 * Math.PI * 52;
  let st = 0;
  const seg = (n: number, col: string) => {
    const L = (C * n) / t;
    const el = n ? (
      <circle cx="70" cy="70" r="52" fill="none" style={{ stroke: col }} strokeWidth="16"
              strokeDasharray={`${L} ${C - L}`} strokeDashoffset={-st} transform="rotate(-90 70 70)" />
    ) : null;
    st += L;
    return el;
  };
  const label = lang === 'en' ? `${a} safe, ${w} caution, ${k} critical` : `${a} aman, ${w} waspada, ${k} kritis`;
  return (
    <svg viewBox="0 0 140 140" width="170" role="img" aria-label={label}>
      {seg(a, 'var(--ok)')}{seg(w, 'var(--warn)')}{seg(k, 'var(--bad)')}
      <text x="70" y="72" textAnchor="middle" style={{ fontSize: 28, fontWeight: 600, fill: 'var(--ink)' }}>{pct}%</text>
      <text x="70" y="90" textAnchor="middle">{tr('Aman')}</text>
    </svg>
  );
}

function CritBars({ rows, lang, tr }: { rows: MonRow[]; lang: Lang; tr: (s: string) => string }) {
  const G: { l: string; col: string; it: MonRow[] }[] = [
    { l: 'PR belum terbit', col: 'var(--badf)', it: rows.filter((x) => (x.pw.st || 'pr0') === 'pr0') },
    { l: 'PR terbit & belum PO', col: 'var(--warnf)', it: rows.filter((x) => ['pr1', 'po0'].includes(x.pw.st)) },
    { l: 'PO terbit / menunggu barang', col: 'var(--blue)', it: rows.filter((x) => x.pw.st === 'po1') },
  ];
  const mx = Math.max(1, ...G.map((g) => g.it.length));
  return (
    <div className="sb w">
      {G.map((g) => (
        <div className="r" key={g.l}>
          <span className="n">{tr(g.l)}<small>{g.it.map((x) => x.nama).join(', ') || '-'}</small></span>
          <div className="tk"><i style={{ width: `${(g.it.length / mx) * 100}%`, background: g.col }} /></div>
          <span className="v"><b>{g.it.length}</b> {g.it.length === 1 ? TXT[lang].line : TXT[lang].lines}</span>
        </div>
      ))}
    </div>
  );
}

function Bars({ M, locale, tr }: { M: AccMonth[]; locale: string; tr: (s: string) => string }) {
  const m = M.map((x) => [x.lbl, x.fc, x.re] as const);
  const mx = Math.max(1, ...m.flatMap((x) => [x[1], x[2]]));
  const H = 170, T = 34, W = 640, g = (W - 44) / 6, bw = 26;
  const fmt = (n: number) => Math.round(n).toLocaleString(locale);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${T + H + 26}`} width="100%" role="img" aria-label={tr('Forecast dan realisasi per bulan')}>
        {[0, 0.5, 1].map((f) => {
          const y = T + H - H * f;
          return (
            <g key={f}>
              <line x1="44" x2={W} y1={y} y2={y} style={{ stroke: 'var(--line)' }} strokeDasharray="3 4" />
              <text x="38" y={y + 4} textAnchor="end">{fmt(mx * f)}</text>
            </g>
          );
        })}
        {m.map((x, i) => {
          const cx = 44 + i * g + g / 2;
          const h1 = (x[1] / mx) * H, h2 = (x[2] / mx) * H;
          const dv = x[1] ? Math.round(((x[2] - x[1]) / x[1]) * 100) : 0;
          const col = Math.abs(dv) > 10 ? 'var(--bad)' : 'var(--ok)';
          return (
            <g key={i}>
              <rect x={cx - bw - 1} y={T + H - h1} width={bw} height={h1} rx="3" style={{ fill: 'var(--brand)', opacity: 0.28 }} />
              <rect x={cx + 1} y={T + H - h2} width={bw} height={h2} rx="3" style={{ fill: 'var(--brand)' }} />
              <rect x={cx - 24} y={T - 26} width="48" height="18" rx="9" style={{ fill: `color-mix(in srgb,${col} 16%,transparent)` }} />
              <text x={cx} y={T - 13} textAnchor="middle" style={{ fill: col, fontWeight: 600 }}>{dv > 0 ? '+' : ''}{dv}%</text>
              <text x={cx} y={T + H + 16} textAnchor="middle">{x[0]}</text>
            </g>
          );
        })}
      </svg>
      <div className="leg">
        <span><i style={{ background: 'var(--brand)', opacity: 0.28 }} />Forecast</span>
        <span><i style={{ background: 'var(--brand)' }} />{tr('Realisasi')}</span>
        <span>{tr('Angka di bawah bulan = deviasi')}</span>
      </div>
    </>
  );
}

function AccLine({ M, tr }: { M: AccMonth[]; tr: (s: string) => string }) {
  const W = 640, H = 140, T = 24, L = 44, g = (W - L) / 6;
  const lo = Math.max(0, Math.floor(Math.min(...M.map((x) => x.acc)) * 10) / 10 - 0.1);
  const y = (v: number) => T + H - ((v - lo) / (1 - lo)) * H;
  const p = M.map((x, i) => [L + i * g + g / 2, y(x.acc)] as const);
  const d = p.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1]).join(' ');
  const last = p[p.length - 1], first = p[0];
  return (
    <>
      <svg viewBox={`0 0 ${W} ${T + H + 24}`} width="100%" role="img" aria-label={tr('Akurasi forecast per bulan (%)')}>
        {[0, 0.5, 1].map((f) => {
          const v = lo + (1 - lo) * f;
          return (
            <g key={f}>
              <line x1={L} x2={W} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--line)' }} strokeDasharray="3 4" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text>
            </g>
          );
        })}
        <path d={`${d} L${last[0]} ${T + H} L${first[0]} ${T + H} Z`} style={{ fill: 'var(--brand)', opacity: 0.12 }} />
        <path d={d} fill="none" style={{ stroke: 'var(--brand)' }} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {p.map((q, i) => {
          const a = M[i].acc;
          const col = a >= 0.9 ? 'var(--ok)' : a >= 0.8 ? 'var(--warn)' : 'var(--bad)';
          return (
            <g key={i}>
              <circle cx={q[0]} cy={q[1]} r="5" style={{ fill: 'var(--card)', stroke: col }} strokeWidth="2.5" />
              <text x={q[0]} y={q[1] - 11} textAnchor="middle" style={{ fill: col, fontWeight: 600 }}>{(a * 100).toFixed(1)}%</text>
              <text x={q[0]} y={T + H + 16} textAnchor="middle">{M[i].lbl}</text>
            </g>
          );
        })}
      </svg>
      <div className="leg">
        <span><i style={{ background: 'var(--ok)' }} />&ge; 90%</span>
        <span><i style={{ background: 'var(--warn)' }} />80 - 89%</span>
        <span><i style={{ background: 'var(--bad)' }} />&lt; 80%</span>
      </div>
    </>
  );
}

/* ───────────────────────── Halaman ───────────────────────── */

const TAG_CLS: Record<PrStage, string> = { pr0: 'bad', pr1: 'warn', po0: 'warn', po1: 'ok' };

export default function Dashboard() {
  const { lang, tr, updatedAt } = useApp();
  const { data, now, loading, error, reload } = useDprData();
  const [f] = useFilters();
  const locale = lang === 'en' ? 'en-US' : 'id-ID';
  const T = TXT[lang];

  const sites = useMemo(() => sortSites(data.sites), [data.sites]);
  const P = useMemo(() => forecastPeriod(data, now, f.mpf || undefined, f.mpt || undefined), [data, now, f.mpf, f.mpt]);
  const rows = useMemo(() => calcMonitoring(data, f.site, P.os, now), [data, f.site, P.os, now]);
  const bagList = useMemo(() => listBagian(data, f.site), [data, f.site]);
  // Daftar purchaser untuk kartu "Barang paling mendesak": dari PR/PO barang kritis pada site terpilih (hook harus sebelum return awal)
  const purList = useMemo(() => {
    const s = new Set<string>();
    rows.filter((x) => x.lv === 'kritis').forEach((x) => prLines(data.pr, x.k, f.site).forEach((l) => { if (l.purchaser) s.add(l.purchaser); }));
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [rows, data.pr, f.site]);
  const bagian = f.bagian !== 'all' && bagList.includes(f.bagian) ? f.bagian : 'all';
  const M = useMemo(() => accDetail(data, f.site, bagian, now, undefined, lang).mon, [data, f.site, bagian, now, lang]);

  const title = (
    <h2 className="ttl">
      Dashboard
      <span className="info" tabIndex={0} role="button" aria-label={tr('Informasi')}>
        <i>i</i>
        <span className="tip">
          {tr(`Ringkasan seluruh gudang per ${now.getDate()} ${monthLabel(0, now, lang)}. Seluruh visualisasi bersumber dari sheet Monitoring Stok dan Forecast deviasi.`)}
        </span>
      </span>
    </h2>
  );

  const siteName = sites.find((s) => s.code === f.site)?.name || f.site;
  const updatedText = updatedAt
    ? ` · ${lang === 'en' ? 'Data updated' : 'Data diperbarui'}: ${updatedAt.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    : '';

  const siteBar = (
    <div className="sites">
      <label className="sel">Site
        <select id="sitesel" aria-label="Site" value={f.site} onChange={(e) => setFilters({ site: e.target.value })}>
          <option value="all">{tr('Semua site')}</option>
          {sites.map((s) => <option key={s.code} value={s.code}>{s.name || s.code}</option>)}
        </select>
      </label>
      <span className="chip">{tr('Periode forecast: ')}{periodLabel(P.os, now, lang)}</span>
      {data.stok.length > 0 && !error && (
        <ExportDashboard
          fileSite={f.site === 'all' ? 'Semua site' : siteName}
          subtitle={`Site: ${f.site === 'all' ? tr('Semua site') : siteName} · ${tr('Periode forecast: ')}${periodLabel(P.os, now, lang)}${updatedText}`}
        />
      )}
    </div>
  );

  if (loading && !data.stok.length) {
    return <>{title}<p className="sub">{T.loading}</p></>;
  }
  if (error) {
    return (
      <>
        {title}
        <div className="banner bad"><i className="ic">{IC.crit}</i>
          <div><b>{T.failed}{error}</b></div>
        </div>
        <button onClick={reload}>{T.retry}</button>
      </>
    );
  }
  if (!data.stok.length) {
    return (
      <>
        {title}
        {siteBar}
        <div className="banner ok"><i className="ic">{IC.ok}</i>
          <div><b>{T.emptyTitle}</b><span>{T.emptyBody}</span></div>
        </div>
      </>
    );
  }

  /* Ringkasan stok */
  const { aman: a, waspada: w, kritis: k } = countLevels(rows);
  const kr = rows.filter((x) => x.lv === 'kritis');
  const noPr = kr.filter((x) => (x.pw.st || 'pr0') === 'pr0').length;
  const acc = sum(M, (x) => x.acc) / 6; // prototipe membagi 6 walau ada bulan tanpa data
  const pc = ((): [number, number, number] => {
    const t = a + w + k;
    if (!t) return [0, 0, 0];
    const r = [a, w, k].map((v) => (v / t) * 100);
    const fl = r.map(Math.floor);
    const left = 100 - fl.reduce((x, y) => x + y, 0);
    r.map((v, i) => [v - fl[i], i] as const)
      .sort((x, y) => y[0] - x[0] || x[1] - y[1])
      .slice(0, left)
      .forEach(([, i]) => { fl[i]++; });
    return [fl[0], fl[1], fl[2]];
  })();

  // Filter purchaser untuk kartu "Barang paling mendesak": hanya purchaser dari PR/PO barang kritis pada site terpilih.
  const pur = f.purchaser !== 'all' && purList.includes(f.purchaser) ? f.purchaser : 'all';
  const urgent = mostUrgent(
    pur === 'all' ? kr : kr.filter((x) => prLines(data.pr, x.k, f.site).some((l) => l.purchaser === pur)),
    5,
  );

  return (
    <>
      {title}
      {siteBar}

      {k ? (
        <div className="banner bad"><i className="ic">{IC.crit}</i>
          <div>
            <b>{k}{tr(' barang berstok kritis')}</b>
            <span>{noPr}{tr(' di antaranya belum memiliki PR. Buka Monitoring Stok untuk rinciannya.')}</span>
          </div>
        </div>
      ) : (
        <div className="banner ok"><i className="ic">{IC.ok}</i>
          <div>
            <b>{tr('Tidak ada barang berstok kritis')}</b>
            <span>{tr('Seluruh barang berada pada kondisi aman atau waspada.')}</span>
          </div>
        </div>
      )}

      <div className="kpis">
        <Kpi cls="k-ok" icon={IC.ok} value={a} label={tr('Barang stok aman')} locale={locale} />
        <Kpi cls="k-warn" icon={IC.warn} value={w} label={tr('Barang stok waspada')} locale={locale} />
        <Kpi cls="k-bad" icon={IC.crit} value={k} label={tr('Barang stok kritis')} locale={locale} />
        <Kpi cls="k-brand" icon={IC.target} value={acc * 100} digits={1} suffix="%" label={tr('Rata-rata akurasi forecast')} locale={locale} />
        <Kpi cls="k-pur" icon={IC.box} value={sum(rows, (x) => x.kurang)} label={tr('Unit perlu didatangkan')} locale={locale} />
      </div>

      <div className="grid2" style={k ? undefined : { gridTemplateColumns: '1fr' }}>
        <div className="card">
          <h2>{tr('Status stok')}</h2>
          <div className="dn">
            <Donut a={a} w={w} k={k} pct={pc[0]} lang={lang} tr={tr} />
            <div className="leg v">
              <span><i style={{ background: 'var(--okf)' }} />{tr('Aman')} ({a}) · {pc[0]}%</span>
              <span><i style={{ background: 'var(--warnf)' }} />{tr('Waspada')} ({w}) · {pc[1]}%</span>
              <span><i style={{ background: 'var(--badf)' }} />{tr('Kritis')} ({k}) · {pc[2]}%</span>
            </div>
          </div>
          <p className="sub" style={{ margin: '12px 0 0', fontSize: 12.5 }}>
            {tr('Aman: stok di atas safety stok + sisa forecast berjalan. Waspada: stok sama dengan batas itu (selisih maksimal 5%). Kritis: stok di bawahnya.')}
          </p>
          <Src label="Monitoring Stok" to="/monitoring-stok" tr={tr} />
        </div>

        {k ? (
          <div className="card">
            <h2>{tr('Kondisi stok kritis')}</h2>
            <p className="sub">{tr('Jumlah line barang berstok kritis berdasarkan posisi pengadaan.')}</p>
            <CritBars rows={kr} lang={lang} tr={tr} />
            <Src label="Monitoring Stok" to="/monitoring-stok" tr={tr} />
          </div>
        ) : null}
      </div>

      {k ? (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="chead">
            <div>
              <h2>{tr('Barang paling mendesak')}</h2>
              <p className="sub" style={{ margin: 0 }}>{tr('Diurutkan dari estimasi habis paling dekat.')}</p>
            </div>
            <label className="sel">Purchaser
              <select id="pur" value={pur} onChange={(e) => setFilters({ purchaser: e.target.value })}>
                <option value="all">{lang === 'en' ? 'All purchasers' : 'Semua purchaser'}</option>
                {purList.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          </div>
          {urgent.length === 0 && (
            <p className="sub" style={{ margin: '8px 0' }}>{lang === 'en' ? 'No urgent items for this purchaser.' : 'Tidak ada barang mendesak untuk purchaser ini.'}</p>
          )}
          <div className="ug">
            {urgent.map((x, i) => {
              const stg = STAGES.find((s) => s[0] === (x.pw.st || 'pr0')) ?? STAGES[0];
              const d = x.hab ? Math.max(0, Math.ceil((x.hab.getTime() - now.getTime()) / 864e5)) : null;
              const lines = prLines(data.pr, x.k, f.site).filter((l) => pur === 'all' || l.purchaser === pur);
              const siteName = (c: string) => data.sites.find((s) => s.code === c)?.name || c;
              const num = (n: number) => Math.round(n).toLocaleString(locale);
              return (
                <div className="ur" key={x.k}>
                  <span className="rk">{i + 1}</span>
                  <div className="nm">{x.nama}<small>{x.k}</small></div>
                  <div className="dl">
                    <b>{d === null ? '-' : d + tr(' hari lagi')}</b>
                    <small>{x.hab ? formatDate(x.hab, lang) : ''}</small>
                  </div>
                  <div className="uq"><b>{num(x.kurang)} {x.uom}</b><small>{lang === 'en' ? 'to be delivered' : 'perlu didatangkan'}</small></div>
                  <span className={`tag ${TAG_CLS[stg[0] as PrStage]}`}>{lang === 'en' ? stg[2] : stg[1]}</span>
                  {lines.length > 0 && (
                    <ul className="pl">
                      {lines.map((l, j) => (
                        <li key={l.kind + l.no + j}>
                          {f.site === 'all' ? <span className="st">{siteName(l.site)}</span> : null}
                          <b>{l.kind === 'po' ? 'PO' : 'PR'} {l.no}</b>
                          {l.kind === 'pr' ? <em>{lang === 'en' ? ' (no PO yet)' : ' (belum PO)'}</em> : null}
                          <span>{lang === 'en' ? 'Qty' : 'Qty'} {num(l.qty)} {x.uom}</span>
                          {l.kind === 'po' && l.vendor ? <span>{lang === 'en' ? 'Vendor' : 'Vendor'}: {l.vendor}</span> : null}
                          {l.purchaser ? <span>{lang === 'en' ? 'Purchaser' : 'Purchaser'}: {l.purchaser}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
          <Src label="Monitoring Stok" to="/monitoring-stok" tr={tr} />
        </div>
      ) : null}

      <div className="card" style={{ marginTop: 12 }}>
        <div className="chead">
          <div>
            <h2>{tr('Akurasi rencana vs realisasi')}</h2>
            <p className="sub" style={{ margin: 0 }}>{tr('Rata-rata akurasi 6 bulan:')} <b>{(acc * 100).toFixed(1)}%</b></p>
          </div>
          <label className="sel">{tr('Bagian / user pembuat forecast')}
            <select id="bag" value={bagian} onChange={(e) => setFilters({ bagian: e.target.value })}>
              <option value="all">{tr('Semua bagian')}</option>
              {bagList.map((b) => <option key={b} value={b}>{b === BAGIAN_UNKNOWN ? tr(b) : b}</option>)}
            </select>
          </label>
        </div>
        <Bars M={M} locale={locale} tr={tr} />
        <h3>{tr('Akurasi forecast per bulan (%)')}</h3>
        <AccLine M={M} tr={tr} />
        <Src label="Forecast deviasi" to="/forecast-deviasi" tr={tr} />
      </div>
    </>
  );
}
