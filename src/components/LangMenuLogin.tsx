// Pilihan bahasa untuk halaman login (Tailwind): tombol bendera + kode + panah, menu turun berisi bahasa lain.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { FlagEN, FlagID } from './Flags';

type L = 'id' | 'en';
const LANGS: { v: L; code: string; name: string; flag: ReactNode }[] = [
  { v: 'en', code: 'En', name: 'English', flag: <FlagEN /> },
  { v: 'id', code: 'Id', name: 'Bahasa Indonesia', flag: <FlagID /> },
];

export default function LangMenuLogin({ value, onChange }: { value: L; onChange: (l: L) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cur = LANGS.find((l) => l.v === value) ?? LANGS[0];

  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="Bahasa / Language"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#4A628A] focus:border-[#4A628A]"
      >
        <span className="block rounded-[3px] overflow-hidden leading-none">{cur.flag}</span>
        <span>{cur.code}</span>
        <ChevronDown size={14} className="text-slate-500" />
      </button>
      {open && (
        <div role="listbox" aria-label="Bahasa / Language"
             className="absolute right-0 top-full mt-1.5 min-w-full rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {LANGS.filter((l) => l.v !== value).map((l) => (
            <button
              key={l.v}
              type="button"
              role="option"
              aria-selected={false}
              title={l.name}
              onClick={() => { onChange(l.v); setOpen(false); }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-100 focus-visible:bg-slate-100 focus:outline-none cursor-pointer"
            >
              <span className="block rounded-[3px] overflow-hidden leading-none">{l.flag}</span>
              <span>{l.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
