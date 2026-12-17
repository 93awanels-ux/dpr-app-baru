// src/components/PageParts.tsx
// Bagian halaman yang dipakai bersama oleh Monitoring Stok, Pemerataan Stok, dan Forecast Deviasi
// (judul dengan tooltip info, pilih Site, rentang periode). Mengikuti ttl/siteBar/perSel2 di prototipe.
import { Fragment, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { setFilters, sortSites, useFilters } from '../hooks/useFilters';
import type { SiteInfo } from '../lib/dpr';

/** Judul halaman + tombol (i) berisi penjelasan. `info` = daftar paragraf (sudah diterjemahkan). */
export function PageTitle({ title, info }: { title: string; info: string[] }) {
  const { tr } = useApp();
  return (
    <h2 className="ttl">
      {title}
      <span className="info" tabIndex={0} role="button" aria-label={tr('Informasi')}>
        <i>i</i>
        <span className="tip">
          {info.map((p, i) => (
            <Fragment key={i}>{i > 0 && <><br /><br /></>}{p}</Fragment>
          ))}
        </span>
      </span>
    </h2>
  );
}

/** Pilih Site (nilai = kode site, tampilan = nama). `children` tampil di sebelahnya. */
export function SiteBar({ sites, children }: { sites: SiteInfo[]; children?: ReactNode }) {
  const { tr } = useApp();
  const [f] = useFilters();
  return (
    <div className="sites">
      <label className="sel">Site
        <select id="sitesel" aria-label="Site" value={f.site} onChange={(e) => setFilters({ site: e.target.value })}>
          <option value="all">{tr('Semua site')}</option>
          {sortSites(sites).map((s) => <option key={s.code} value={s.code}>{s.name || s.code}</option>)}
        </select>
      </label>
      {children}
    </div>
  );
}

/** Rentang tanggal (mulai s.d akhir). */
export function PeriodRange({ label, from, to, onFrom, onTo }: {
  label: string; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void;
}) {
  const { lang, tr } = useApp();
  return (
    <div className="sel">{label}
      <div className="dr">
        <input type="date" value={from} aria-label={tr('Tanggal mulai')} onChange={(e) => onFrom(e.target.value)} />
        <span>{lang === 'en' ? 'to' : 's.d'}</span>
        <input type="date" value={to} aria-label={tr('Tanggal akhir')} onChange={(e) => onTo(e.target.value)} />
      </div>
    </div>
  );
}
