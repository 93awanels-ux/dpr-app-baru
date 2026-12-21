// src/hooks/useFilters.ts
// Filter yang dipakai bersama antar halaman (sama seperti variabel global di prototipe):
// SITE, BAGIAN, PURCHASER, MPF/MPT (periode forecast Monitoring & Pemerataan), PF/PT (periode Forecast Deviasi).
// Disimpan di memori modul, jadi tetap terjaga saat pindah halaman (hilang saat halaman dimuat ulang).
// Pengecualian: PURCHASER juga disimpan di localStorage (kunci 'dpr.purchaser'), jadi diingat setelah dimuat ulang.
import { useCallback, useSyncExternalStore } from 'react';
import type { SiteInfo } from '../lib/dpr';

export interface Filters {
  /** Kode site, atau 'all'. */
  site: string;
  /** Nama bagian, atau 'all'. */
  bagian: string;
  /** Nama purchaser untuk kartu "Barang paling mendesak" di Dashboard, atau 'all'. Diingat di localStorage. */
  purchaser: string;
  /** Periode forecast Monitoring/Pemerataan (YYYY-MM-DD); kosong = bulan berjalan. */
  mpf: string;
  mpt: string;
  /** Periode Forecast Deviasi; kosong = 6 bulan lalu sampai akhir bulan lalu. */
  pf: string;
  pt: string;
}

const PUR_KEY = 'dpr.purchaser';
function readPurchaser(): string {
  try {
    return window.localStorage.getItem(PUR_KEY) || 'all';
  } catch {
    return 'all';
  }
}

let state: Filters = { site: 'all', bagian: 'all', purchaser: readPurchaser(), mpf: '', mpt: '', pf: '', pt: '' };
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
  if (patch.purchaser !== undefined) {
    try {
      if (patch.purchaser === 'all') window.localStorage.removeItem(PUR_KEY);
      else window.localStorage.setItem(PUR_KEY, patch.purchaser);
    } catch {
      /* penyimpanan tidak tersedia: tetap diingat di memori */
    }
  }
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
