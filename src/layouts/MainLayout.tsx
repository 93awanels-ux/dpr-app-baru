// src/layouts/MainLayout.tsx
// Kerangka tunggal untuk semua halaman setelah login: TopBar + Sidebar (+ navigasi bawah di HP).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp, type GrupPick, type Lang } from '../context/AppContext';
import { FlagEN, FlagID } from '../components/Flags';
import '../styles/app.css';

const BI = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const sv = (path: ReactNode, w = 18) => (
  <svg viewBox="0 0 24 24" width={w} height={w} fill="none" stroke="currentColor" strokeWidth="2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
);

interface NavItem { path: string; label: string; short: string; icon: ReactNode; adminOnly?: boolean }
const NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', short: 'Dashboard', icon: sv(<>
      <rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>) },
  { path: '/monitoring-stok', label: 'Monitoring Stok', short: 'Monitoring', icon: sv(<>
      <rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>) },
  { path: '/pemerataan-stok', label: 'Pemerataan stok', short: 'Pemerataan', icon: sv(
      <path d="M7 7h13M7 7l3-3M7 7l3 3M17 17H4M17 17l-3-3M17 17l-3 3" />) },
  { path: '/forecast-deviasi', label: 'Forecast deviasi', short: 'Forecast', icon: sv(<>
      <path d="M3 17l6-6 4 4 8-9" /><path d="M15 6h6v6" /></>) },
  { path: '/unggah-data', label: 'Unggah data', short: 'Unggah', adminOnly: true, icon: sv(<>
      <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>) },
];

const LogoMark = () => (
  <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
    <rect width="32" height="32" rx="9" style={{ fill: 'var(--brand)' }} />
    <rect x="7" y="16" width="4" height="9" rx="1.5" style={{ fill: 'var(--card)' }} />
    <rect x="14" y="10" width="4" height="15" rx="1.5" style={{ fill: 'var(--card)' }} />
    <rect x="21" y="6" width="4" height="19" rx="1.5" style={{ fill: 'var(--card)', opacity: 0.85 }} />
  </svg>
);

const GRUP_OPTS: { v: GrupPick; label: string }[] = [
  { v: 'all', label: 'Semua kelompok' },
  { v: 'packaging', label: 'Packaging Material' },
  { v: 'support', label: 'Support Material' },
];

const LANGS: { v: Lang; code: string; name: string; flag: ReactNode }[] = [
  { v: 'en', code: 'En', name: 'English', flag: <FlagEN /> },
  { v: 'id', code: 'Id', name: 'Bahasa Indonesia', flag: <FlagID /> },
];

const initial = (name: string) => (name.trim()[0] || 'U').toUpperCase();

export default function MainLayout() {
  const { lang, changeLang, toggleTheme, tr, grup, setGrup, profile, isAdmin, signOut, updatedAt, toastMsg } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  // Tutup menu profil saat klik di luar / tekan Esc
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!langRef.current?.contains(t)) setLangOpen(false);
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenuOpen(false); setLangOpen(false); btnRef.current?.focus(); }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  // Tiap pindah halaman: tutup menu, gulir ke atas, putar animasi masuk
  useEffect(() => {
    setMenuOpen(false);
    setLangOpen(false);
    window.scrollTo(0, 0);
    const m = mainRef.current;
    if (m) { m.classList.remove('anim'); void m.offsetWidth; m.classList.add('anim'); }
  }, [pathname]);

  const cur = LANGS.find((l) => l.v === lang) ?? LANGS[0];
  const items = NAV.filter((n) => !n.adminOnly || isAdmin);
  const name = profile?.full_name || (isAdmin ? 'Admin' : 'Viewer');
  const roleText = isAdmin ? 'Admin' : 'Viewer';

  const stamp = (() => {
    if (!updatedAt) return '';
    const u = updatedAt, M = lang === 'en' ? BE : BI;
    return `${u.getDate()} ${M[u.getMonth()]} ${u.getFullYear()}, ${String(u.getHours()).padStart(2, '0')}:${String(u.getMinutes()).padStart(2, '0')}`;
  })();

  return (
    <div className="dpr-app">
      <header className="top">
        <div className="bar">
          <span className="ggf"><img src="/ggf-logo.png" alt="Great Giant Foods" /></span>
          <span className="vsep" aria-hidden="true" />
          <div className="ht">
            <h1>DEMAND PLANNER REPORTING</h1>
            <small>Warehouse &amp; Distribution - Dept.</small>
          </div>
        </div>

        <div className="bar r">
          {stamp && <span className="chip">{tr('Data diperbarui: ')}{stamp}</span>}
          <select className="gsel" aria-label={tr('Kelompok material')} value={grup}
                  onChange={(e) => setGrup(e.target.value as GrupPick)}>
            {GRUP_OPTS.map((o) => <option key={o.v} value={o.v}>{tr(o.label)}</option>)}
          </select>
          <div className="lw" ref={langRef}>
            <button className="lng" aria-label="Bahasa / Language" aria-haspopup="listbox" aria-expanded={langOpen}
                    onClick={() => { setLangOpen((v) => !v); setMenuOpen(false); }}>
              {cur.flag}
              <span>{cur.code}</span>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div className="lmenu" role="listbox" aria-label="Bahasa / Language" hidden={!langOpen}>
              {LANGS.filter((l) => l.v !== lang).map((l) => (
                <button key={l.v} role="option" aria-selected={false} className="lopt" title={l.name}
                        onClick={() => { changeLang(l.v); setLangOpen(false); }}>
                  {l.flag}
                  <span>{l.code}</span>
                </button>
              ))}
            </div>
          </div>
          <button className="ib" aria-label={tr('Tema')} onClick={toggleTheme}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
            </svg>
          </button>

          <div className="pw">
            <button ref={btnRef} className="prof" aria-haspopup="true" aria-expanded={menuOpen}
                    onClick={() => { setMenuOpen((v) => !v); setLangOpen(false); }}>
              <span className="av">{initial(name)}</span>
              <span className="pn">{name}</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div ref={menuRef} className="pmenu" hidden={!menuOpen}>
              <div className="ph">
                <span className="av xl">{initial(name)}</span>
                <div><b>{name}</b><small>{tr(isAdmin ? 'Akses penuh' : 'Hanya lihat')}</small></div>
              </div>
              <button className="mi out" onClick={() => void signOut()}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
                </svg>
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Layar sempit: pilihan kelompok pindah ke baris sendiri di bawah header */}
      <div className="gbar">
        <label htmlFor="gbar-sel">{tr('Kelompok material')}</label>
        <select id="gbar-sel" value={grup} onChange={(e) => setGrup(e.target.value as GrupPick)}>
          {GRUP_OPTS.map((o) => <option key={o.v} value={o.v}>{tr(o.label)}</option>)}
        </select>
      </div>

      <div className="app">
        <nav role="tablist" aria-orientation="vertical">
          <div className="brand">
            <span className="logo"><LogoMark /></span>
            <div><b>Demand Planner</b><small>Reporting</small></div>
          </div>
          <div className="grp">Menu</div>
          {items.map((n) => (
            <button key={n.path} role="tab" aria-selected={pathname === n.path} onClick={() => navigate(n.path)}>
              {n.icon}
              <span className="f">{tr(n.label)}</span>
              <span className="s">{tr(n.short)}</span>
            </button>
          ))}
          <div className="nf">
            <span className="av">{initial(name)}</span>
            <div><b>{roleText}</b><small>{tr(isAdmin ? 'Bisa unggah data' : 'Hanya lihat')}</small></div>
          </div>
        </nav>

        <main ref={mainRef}><Outlet /></main>
      </div>

      <div id="toast" role="status" className={toastMsg ? 'on' : ''}>{toastMsg}</div>
    </div>
  );
}
