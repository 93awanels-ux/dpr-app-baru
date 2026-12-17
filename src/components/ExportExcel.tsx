// src/components/ExportExcel.tsx
// Tombol "Unduh Excel" (exportXlsx di prototipe): sheet data + sheet Informasi.
import { useApp } from '../context/AppContext';
import { useFilters } from '../hooks/useFilters';
import { iso } from '../lib/dpr';

export type Cell = string | number | Date;
export interface ExportSpec {
  name: string;
  file: string;
  H: string[];
  R: Cell[][];
  meta: [string, string][];
  /** Nama site untuk nama file; kosong = semua site. */
  siteName: string;
}

/** Tanggal tanpa jam. */
export const dOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** "YYYY-MM-DD" menjadi Date; teks lain dikembalikan apa adanya. */
export const isoD = (s: string): Cell =>
  /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : s || '';

const slug = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function ExportExcel({ spec }: { spec: () => ExportSpec }) {
  const { lang, tr, toast } = useApp();
  const [f] = useFilters();

  const run = async () => {
    try {
      // xlsx berat: baru dimuat saat tombol ditekan
      const XLSX = await import('xlsx');
      const d = spec();
      const ws = XLSX.utils.aoa_to_sheet([d.H, ...d.R], { cellDates: true });
      ws['!cols'] = d.H.map((h, i) => ({
        wch: Math.min(36, Math.max(11, h.length + 2,
          ...d.R.slice(0, 80).map((r) => (r[i] instanceof Date ? 12 : String(r[i] ?? '').length + 2)))),
      }));
      Object.keys(ws).forEach((a) => {
        if (a[0] !== '!' && ws[a]?.t === 'd') ws[a].z = 'dd-mmm-yyyy';
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, tr(d.name).slice(0, 31));
      const info = [
        [tr('Diekspor'), new Date().toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')],
        ...d.meta.map(([a, b]) => [tr(a), tr(b)]),
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info), tr('Informasi'));
      XLSX.writeFile(wb, `${d.file}_${slug(f.site === 'all' ? 'Semua-site' : d.siteName)}_${iso(new Date())}.xlsx`, { cellDates: true });
      toast(tr('File berhasil diunduh'));
    } catch {
      toast(tr('Gagal mengunduh file'));
    }
  };

  return (
    <button className="exp" onClick={() => void run()}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
           strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16" />
      </svg>
      <span>{tr('Unduh Excel')}</span>
    </button>
  );
}
