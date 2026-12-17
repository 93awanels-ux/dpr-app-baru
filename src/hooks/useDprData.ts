import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { EMPTY_DATA, monthOffset } from '../lib/dpr';
import type { DprData, PrRow, QtyRow, SiteInfo, StokRow } from '../lib/dpr';

/**
 * Mengambil data Supabase SATU KALI untuk semua halaman, lalu mengubahnya ke bentuk
 * yang dipakai fungsi hitung di src/lib/dpr (forecast/realisasi berbentuk offset bulan
 * terhadap bulan berjalan). Hasilnya disimpan di memori modul, jadi pindah halaman
 * tidak mengambil ulang data.
 */

type Raw = Record<string, unknown>;

const PAGE = 1000; // batas baris per permintaan di Supabase
const TTL_MS = 5 * 60 * 1000; // data dianggap basi setelah 5 menit

async function fetchAll(table: string, columns: string, order: string[], filters?: Record<string, string>): Promise<Raw[]> {
  const out: Raw[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(columns);
    if (filters) for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
    for (const o of order) q = q.order(o);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(table + ': ' + error.message);
    const rows = (data ?? []) as unknown as Raw[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

const s = (v: unknown): string => (v == null ? '' : String(v));
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/** Stok terbaru: untuk tiap site dipakai tanggal snapshot paling baru. */
async function fetchLatestStock(sites: SiteInfo[]): Promise<Raw[]> {
  const parts = await Promise.all(
    sites.map(async (site) => {
      const { data, error } = await supabase
        .from('stock_snapshots')
        .select('snapshot_date')
        .eq('site_code', site.code)
        .order('snapshot_date', { ascending: false })
        .limit(1);
      if (error) throw new Error('stock_snapshots: ' + error.message);
      const last = (data as unknown as Raw[] | null)?.[0]?.snapshot_date;
      if (!last) return [] as Raw[];
      return fetchAll('stock_snapshots', 'site_code,warehouse_code,material_code,qty', ['id'], {
        site_code: site.code,
        snapshot_date: s(last),
      });
    }),
  );
  return parts.flat();
}

export async function loadDprData(now: Date): Promise<DprData> {
  const sitesRaw = await fetchAll('sites', 'code,name', ['code']);
  const sites: SiteInfo[] = sitesRaw.map((r) => ({ code: s(r.code), name: s(r.name) }));

  const [stokRaw, fcRaw, reRaw, prRaw, matRaw, whRaw, teamRaw] = await Promise.all([
    fetchLatestStock(sites),
    fetchAll('forecasts', 'site_code,warehouse_code,material_code,month,qty', ['id']),
    fetchAll('actuals', 'site_code,warehouse_code,material_code,month,qty', ['id']),
    fetchAll(
      'procurement',
      'site_code,material_code,pr_no,pr_qty,pr_delivery,po_no,po_qty,po_delivery,vendor,purchaser',
      ['id'],
    ),
    fetchAll('materials', 'code,description,uom', ['code']),
    fetchAll('warehouses', 'site_code,code,name,team_id', ['id']),
    fetchAll('teams', 'id,name', ['id']),
  ]);

  const mat = new Map(matRaw.map((r) => [s(r.code), r]));
  const team = new Map(teamRaw.map((r) => [s(r.id), s(r.name)]));
  const wh = new Map(whRaw.map((r) => [s(r.site_code) + '|' + s(r.code), r]));

  const gudangNama = (site: string, code: string): string => s(wh.get(site + '|' + code)?.name) || code;
  const bagianOf = (site: string, code: string): string | undefined => {
    const tid = wh.get(site + '|' + code)?.team_id;
    return tid == null ? undefined : team.get(s(tid)) || undefined;
  };

  const stok: StokRow[] = stokRaw.map((r) => {
    const site = s(r.site_code);
    const gudang = s(r.warehouse_code);
    const kode = s(r.material_code);
    const m = mat.get(kode);
    return {
      kode,
      nama: s(m?.description) || kode,
      satuan: s(m?.uom) || 'PCS',
      site,
      gudang,
      gudangNama: gudangNama(site, gudang),
      stok: n(r.qty),
    };
  });

  const toQty = (withBagian: boolean) => (r: Raw): QtyRow => {
    const site = s(r.site_code);
    const gudang = s(r.warehouse_code);
    const row: QtyRow = {
      kode: s(r.material_code),
      site,
      gudang,
      o: monthOffset(s(r.month), now),
      qty: n(r.qty),
    };
    if (withBagian) row.bagian = bagianOf(site, gudang);
    return row;
  };
  const fc = fcRaw.map(toQty(true)).filter((x) => Number.isFinite(x.o));
  const real = reRaw.map(toQty(false)).filter((x) => Number.isFinite(x.o));

  const pr: PrRow[] = prRaw.map((r) => ({
    kode: s(r.material_code),
    site: s(r.site_code),
    no_pr: s(r.pr_no),
    qty_pr: n(r.pr_qty),
    delivery_pr: s(r.pr_delivery),
    no_po: s(r.po_no),
    qty_po: n(r.po_qty),
    delivery_po: s(r.po_delivery),
    vendor: s(r.vendor),
    purchaser: s(r.purchaser),
  }));

  return { stok, fc, real, pr, sites };
}

// ---- Cache bersama antar halaman ----
interface Cache {
  data: DprData;
  now: Date;
  at: number;
}
let cache: Cache | null = null;
let inflight: Promise<Cache> | null = null;
const listeners = new Set<() => void>();

function refresh(): Promise<Cache> {
  if (!inflight) {
    const now = new Date();
    inflight = loadDprData(now)
      .then((data) => {
        cache = { data, now, at: Date.now() };
        return cache;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Panggil setelah unggah data berhasil agar halaman lain memuat data terbaru. */
export function invalidateDprData(): void {
  cache = null;
  listeners.forEach((f) => f());
}

export interface UseDprData {
  data: DprData;
  /** Waktu saat data diambil; dipakai sebagai "hari ini" oleh fungsi hitung. */
  now: Date;
  loading: boolean;
  error: string;
  reload: () => void;
}

export function useDprData(): UseDprData {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState('');

  const load = useCallback((force: boolean) => {
    if (!force && cache && Date.now() - cache.at < TTL_MS) {
      setLoading(false);
      return;
    }
    setLoading(!cache);
    setError('');
    refresh()
      .then(() => {
        setLoading(false);
        setTick((t) => t + 1);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load(false);
    const onInvalidate = () => load(true);
    listeners.add(onInvalidate);
    return () => {
      listeners.delete(onInvalidate);
    };
  }, [load]);

  return {
    data: cache?.data ?? EMPTY_DATA,
    now: cache?.now ?? new Date(),
    loading,
    error,
    reload: () => load(true),
  };
}
