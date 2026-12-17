// src/hooks/useFilters.ts
// Filter yang dipakai bersama antar halaman (sama seperti variabel global di prototipe):
// SITE, BAGIAN, MPF/MPT (periode forecast Monitoring & Pemerataan), PF/PT (periode Forecast Deviasi).
// Disimpan di memori modul, jadi tetap terjaga saat pindah halaman (hilang saat halaman dimuat ulang).
import { useCallback, useSyncExternalStore } from 'react';
import type { SiteInfo } from '../lib/dpr';

export interface Filters {
  /** Kode site, atau 'all'. */
  site: string;
  /** Nama bagian, atau 'all'. */
  bagian: string;
  /** Periode forecast Monitoring/Pemerataan (YYYY-MM-DD); kosong = bulan berjalan. */
  mpf: string;
  mpt: string;
  /** Periode Forecast Deviasi; kosong = 6 bulan lalu sampai akhir bulan lalu. */
  pf: string;
  pt: string;
}

let state: Filters = { site: 'all', bagian: 'all', mpf: '', mpt: '', pf: '', pt: '' };
const listeners = new Set<() => void>();

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const getSnapshot = () => state;

export function setFilters(patch: Partial<Filters>): void {
  state = { ...state, ...patch };
  listeners.forEach((f) => f());
}

export function useFilters(): [Filters, (patch: Partial<Filters>) => void] {
  const f = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const set = useCallback((patch: Partial<Filters>) => setFilters(patch), []);
  return [f, set];
}

/** Urutan site seperti di prototipe; site lain mengikuti sesudahnya. */
const SITE_ORDER = ['TER', 'WK', 'PIR1', 'PIR4', 'PIR6', 'PIR7'];
export function sortSites(sites: SiteInfo[]): SiteInfo[] {
  const rank = (c: string) => {
    const i = SITE_ORDER.indexOf(c);
    return i < 0 ? SITE_ORDER.length : i;
  };
  return [...sites].sort((a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code));
}
