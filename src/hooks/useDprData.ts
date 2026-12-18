import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { EMPTY_DATA, monthOffset } from '../lib/dpr';
import type { DprData, Grup, PrRow, QtyRow, SiteInfo, StokRow } from '../lib/dpr';

/**
 * Mengambil data Supabase SATU KALI untuk semua halaman (semua kelompok material), lalu
 * mengubahnya ke bentuk yang dipakai fungsi hitung di src/lib/dpr (forecast/realisasi
 * berbentuk offset bulan terhadap bulan berjalan). Hasilnya disimpan di memori modul, jadi
 * pindah halaman atau ganti kelompok tidak mengambil ulang data. Penyaringan kelompok
 * (Semua / Packaging / Support) dilakukan di useDprData() sesudah data dimuat.
 */

type Raw = Record<string, unknown>;

const PAGE = 1000; // batas baris per permintaan di Supabase
const TTL_MS = 5 * 60 * 1000; // data dianggap basi setelah 5 menit

async function fetchAll(table: string, columns: string, order: string[]): Promise<Raw[]> {
  const out: Raw[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(columns);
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
const g = (v: unknown): Grup | undefined => (v === 'packaging' || v === 'support' ? v : undefined);

export async function loadDprData(now: Date): Promise<DprData> {
  const sitesRaw = await fetchAll('sites', 'code,name', ['code']);
  const sites: SiteInfo[] = sitesRaw.map((r) => ({ code: s(r.code), name: s(r.name) }));

  const [stokRaw, fcRaw, reRaw, prRaw, matRaw, whRaw, wtRaw, teamRaw] = await Promise.all([
    // View latest_stock: stok terbaru per (site, kelompok)
    fetchAll('latest_stock', 'site_code,warehouse_code,material_code,qty,grup', ['id']),
    fetchAll('forecasts', 'site_code,warehouse_code,material_code,month,qty,grup', ['id']),
    fetchAll('actuals', 'site_code,warehouse_code,material_code,month,qty,grup', ['id']),
    fetchAll(
      'procurement',
      'site_code,material_code,pr_no,pr_qty,pr_delivery,po_no,po_qty,po_delivery,vendor,purchaser,grup',
      ['id'],
    ),
    fetchAll('materials', 'code,description,uom', ['code']),
    fetchAll('warehouses', 'site_code,code,name', ['id']),
    fetchAll('warehouse_teams', 'site_code,warehouse_code,grup,team_id', ['id']),
    fetchAll('teams', 'id,name', ['id']),
  ]);

  const mat = new Map(matRaw.map((r) => [s(r.code), r]));
  const team = new Map(teamRaw.map((r) => [s(r.id), s(r.name)]));
  const wh = new Map(whRaw.map((r) => [s(r.site_code) + '|' + s(r.code), r]));
  // Pemetaan bagian terpisah per kelompok: kunci (site, gudang, kelompok)
  const wt = new Map(wtRaw.map((r) => [s(r.site_code) + '|' + s(r.warehouse_code) + '|' + s(r.grup), s(r.team_id)]));

  const gudangNama = (site: string, code: string): string => s(wh.get(site + '|' + code)?.name) || code;
  const bagianOf = (site: string, code: string, grup: string): string | undefined => {
    const tid = wt.get(site + '|' + code + '|' + grup);
    return tid == null ? undefined : team.get(tid) || undefined;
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
      grup: g(r.grup),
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
      grup: g(r.grup),
    };
    if (withBagian) row.bagian = bagianOf(site, gudang, s(r.grup));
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
    grup: g(r.grup),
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

/** Panggil setelah unggah/hapus data berhasil agar halaman lain memuat data terbaru. */
export function invalidateDprData(): void {
  cache = null;
  listeners.forEach((f) => f());
}

export interface UseDprData {
  /** Data sudah disaring menurut kelompok material yang dipilih di TopBar. */
  data: DprData;
  /** Waktu saat data diambil; dipakai sebagai "hari ini" oleh fungsi hitung. */
  now: Date;
  loading: boolean;
  error: string;
  reload: () => void;
}

export function useDprData(): UseDprData {
  const { grup } = useApp();
  const [tick, setTick] = useState(0);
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

  const full = cache?.data ?? EMPTY_DATA;
  // Objek data tetap sama selama data dan kelompok tidak berubah (dipakai sebagai kunci useMemo di halaman).
  const data = useMemo<DprData>(() => {
    if (grup === 'all') return full;
    const keep = <T extends { grup?: Grup }>(rows: T[]): T[] => rows.filter((r) => r.grup === grup);
    return { ...full, stok: keep(full.stok), fc: keep(full.fc), real: keep(full.real), pr: keep(full.pr) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, grup, tick]);

  return {
    data,
    now: cache?.now ?? new Date(),
    loading,
    error,
    reload: () => load(true),
  };
}
