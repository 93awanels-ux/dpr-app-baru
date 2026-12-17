// src/components/ExportDashboard.tsx
// Pilihan "Unduh" PDF/JPG pada Dashboard (exportImage di prototipe): salinan isi halaman
// tanpa pilihan Site, tombol info, dan tautan sumber data, ditambah kepala laporan.
import { toJpeg } from 'html-to-image';
import { useApp } from '../context/AppContext';
import { iso } from '../lib/dpr';

/**
 * html-to-image menyalin isi <svg> tanpa gaya dari CSS, sehingga warna dan ukuran teks grafik hilang.
 * Gaya yang sedang berlaku ditempel langsung ke tiap elemen SVG sebelum difoto.
 */
const SVG_PROPS = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'font-family', 'font-size', 'font-weight',
  'letter-spacing', 'text-anchor', 'dominant-baseline', 'stop-color', 'stop-opacity',
];
function inlineSvgStyles(root: HTMLElement) {
  root.querySelectorAll('svg').forEach((svg) => {
    const box = svg.getBoundingClientRect();
    const els = [svg, ...Array.from(svg.querySelectorAll<SVGElement>('*'))];
    // Baca semua gaya lebih dulu, baru ditulis
    const styles = els.map((el) => {
      const cs = getComputedStyle(el);
      return SVG_PROPS.map((p) => [p, cs.getPropertyValue(p)] as const);
    });
    els.forEach((el, i) => styles[i].forEach(([p, v]) => { if (v) el.style.setProperty(p, v); }));
    if (box.width && box.height) {
      svg.style.width = `${box.width}px`;
      svg.style.height = `${box.height}px`;
    }
  });
}

interface Props {
  /** Nama site untuk nama file. */
  fileSite: string;
  /** Baris keterangan di bawah judul laporan. */
  subtitle: string;
}

export default function ExportDashboard({ fileSite, subtitle }: Props) {
  const { tr, toast } = useApp();

  const run = async (kind: 'pdf' | 'jpg', from: HTMLElement) => {
    const main = from.closest('main');
    const app = from.closest('.dpr-app');
    if (!main || !app) return;
    toast(tr('Menyiapkan file…'));
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-99999px;top:0';
    try {
      const width = Math.max(720, Math.round(main.clientWidth));
      const wrap = document.createElement('div');
      wrap.className = 'dpr-capture';
      wrap.style.cssText = `width:${width}px;box-sizing:border-box;padding:24px;background:var(--bg);color:var(--ink)`;
      wrap.innerHTML =
        '<style>.dpr-capture *{animation:none!important;transition:none!important}</style>' +
        '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;padding-bottom:14px;border-bottom:3px solid var(--brand)">' +
        '<img src="/ggf-logo.png" alt="" style="height:44px">' +
        '<div><div style="font-size:18px;font-weight:600">DEMAND PLANNER REPORTING</div>' +
        '<div style="font-size:12px;color:var(--mute)">Warehouse &amp; Distribution - Dept.</div></div></div>';
      const sub = document.createElement('div');
      sub.style.cssText = 'font-size:12.5px;color:var(--mute);margin-bottom:16px';
      sub.textContent = subtitle;
      const copy = main.cloneNode(true) as HTMLElement;
      copy.className = '';
      copy.style.cssText = 'padding:0;margin:0;max-width:none;display:block';
      copy.querySelectorAll('.sites,.exp,.info,.src').forEach((e) => e.remove());
      // Pilihan di dalam kartu (mis. Bagian) harus menampilkan nilai yang sedang dipilih
      const selects = main.querySelectorAll('select');
      const kept = Array.from(selects).filter((s) => !s.closest('.sites'));
      copy.querySelectorAll('select').forEach((s, i) => { s.value = kept[i]?.value ?? s.value; });
      wrap.append(sub, copy);
      holder.appendChild(wrap);
      app.appendChild(holder);
      await Promise.all(Array.from(wrap.querySelectorAll('img')).map((i) => i.decode().catch(() => undefined)));

      inlineSvgStyles(wrap);

      const height = Math.ceil(wrap.getBoundingClientRect().height);
      let pixelRatio = 2;
      while (width * pixelRatio * height * pixelRatio > 3.2e7 && pixelRatio > 1) pixelRatio -= 0.25;
      const jpg = await toJpeg(wrap, { quality: 0.92, pixelRatio, width, height });
      const name = `Dashboard_${fileSite.replace(/[^A-Za-z0-9]+/g, '-')}_${iso(new Date())}`;

      if (kind === 'jpg') {
        const a = document.createElement('a');
        a.href = jpg;
        a.download = name + '.jpg';
        a.click();
      } else {
        const { jsPDF } = await import('jspdf');
        const pw = 595;
        const ph = Math.min(14400, Math.round((pw * height) / width));
        const pdf = new jsPDF({ unit: 'pt', format: [pw, ph], orientation: ph >= pw ? 'p' : 'l' });
        pdf.addImage(jpg, 'JPEG', 0, 0, pw, ph);
        pdf.save(name + '.pdf');
      }
      toast(tr('File berhasil diunduh'));
    } catch {
      toast(tr('Gagal mengunduh file'));
    } finally {
      holder.remove();
    }
  };

  return (
    <label className="sel xs">{tr('Unduh')}
      <select id="exsel" aria-label={tr('Unduh')} value=""
              onChange={(e) => { const v = e.target.value; if (v === 'pdf' || v === 'jpg') void run(v, e.target); }}>
        <option value="">{tr('Pilih format…')}</option>
        <option value="pdf">PDF</option>
        <option value="jpg">JPG</option>
      </select>
    </label>
  );
}
