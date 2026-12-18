// src/context/AppContext.tsx
// State global: bahasa, tema, sesi login + profil (role), toast, dan waktu pembaruan data.
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { translate } from '../i18n/en';

export type Lang = 'id' | 'en';
export type ThemePref = 'light' | 'dark' | 'system';
export type Role = 'admin' | 'viewer';
/** Kelompok material yang ditampilkan: semua, atau satu kelompok. */
export type GrupPick = 'all' | 'packaging' | 'support';

export interface Profile {
  id: string;
  full_name: string | null;
  role: Role;
  active: boolean;
}

interface AppState {
  lang: Lang;
  changeLang: (l: Lang) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  /** Terjemahkan teks sumber (Indonesia) ke bahasa aktif. */
  tr: (text: string) => string;

  /** Kelompok material aktif (menyaring semua halaman; Unggah Data wajib kelompok spesifik). */
  grup: GrupPick;
  setGrup: (g: GrupPick) => void;

  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  authLoading: boolean;
  signOut: () => Promise<void>;

  updatedAt: Date | null;
  refreshUpdated: () => Promise<void>;

  toastMsg: string;
  toast: (msg: string) => void;
}

const Ctx = createContext<AppState | null>(null);

const read = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* abaikan */ }
};
const systemDark = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (read('lang') === 'en' ? 'en' : 'id'));
  const [themePref, setThemePref] = useState<ThemePref>(() => {
    const t = read('theme');
    return t === 'light' || t === 'dark' ? t : 'system';
  });
  const [sysDark, setSysDark] = useState(systemDark);
  const [grup, setGrupState] = useState<GrupPick>(() => {
    const v = read('grup');
    return v === 'packaging' || v === 'support' ? v : 'all';
  });

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);

  /* ── Tema ── */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const theme: 'light' | 'dark' = themePref === 'system' ? (sysDark ? 'dark' : 'light') : themePref;

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = theme;              // untuk CSS prototipe (.dpr-app)
    r.classList.toggle('dark', theme === 'dark'); // untuk kelas dark: milik Tailwind
  }, [theme]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  /* ── Sesi login ── */
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setSessionReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setSessionReady(true);
      if (!s) { setProfile(null); setProfileReady(true); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  /* ── Profil (role, bahasa, tema) ── */
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) { setProfile(null); setProfileReady(true); return; }
    let alive = true;
    setProfileReady(false);
    supabase
      .from('profiles')
      .select('id, full_name, role, active, language, theme')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        if (data) {
          setProfile({
            id: data.id as string,
            full_name: (data.full_name as string | null) ?? null,
            role: data.role === 'admin' ? 'admin' : 'viewer',
            active: data.active !== false,
          });
          if (data.language === 'id' || data.language === 'en') {
            setLang(data.language); write('lang', data.language);
          }
          if (data.theme === 'light' || data.theme === 'dark') {
            setThemePref(data.theme); write('theme', data.theme);
          }
        } else {
          // Akun belum punya baris profil: perlakukan sebagai viewer.
          setProfile({ id: userId, full_name: null, role: 'viewer', active: true });
        }
        setProfileReady(true);
      });
    return () => { alive = false; };
  }, [userId]);

  const saveProfile = useCallback((patch: { language?: Lang; theme?: ThemePref }) => {
    if (!userId) return;
    void supabase.from('profiles').update(patch).eq('id', userId).then(() => undefined);
  }, [userId]);

  const changeLang = useCallback((l: Lang) => {
    setLang(l); write('lang', l); saveProfile({ language: l });
  }, [saveProfile]);

  const toggleTheme = useCallback(() => {
    const next: ThemePref = theme === 'dark' ? 'light' : 'dark';
    setThemePref(next); write('theme', next); saveProfile({ theme: next });
  }, [theme, saveProfile]);

  const tr = useCallback((text: string) => translate(text, lang), [lang]);

  const setGrup = useCallback((g: GrupPick) => { setGrupState(g); write('grup', g); }, []);

  /* ── Waktu pembaruan data terakhir (dari riwayat unggah) ── */
  const refreshUpdated = useCallback(async () => {
    const { data, error } = await supabase
      .from('import_batches')
      .select('created_at')
      .order('created_at', { ascending: false })
      .limit(1);
    if (!error && data && data[0]?.created_at) setUpdatedAt(new Date(data[0].created_at as string));
  }, []);

  useEffect(() => { if (userId) void refreshUpdated(); }, [userId, refreshUpdated]);

  /* ── Toast ── */
  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, []);

  const value = useMemo<AppState>(() => ({
    lang, changeLang, theme, toggleTheme, tr, grup, setGrup,
    session, profile, isAdmin: profile?.role === 'admin',
    authLoading: !sessionReady || (!!session && !profileReady),
    signOut, updatedAt, refreshUpdated, toastMsg, toast,
  }), [lang, changeLang, theme, toggleTheme, tr, grup, setGrup, session, profile, sessionReady, profileReady,
       signOut, updatedAt, refreshUpdated, toastMsg, toast]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp harus dipakai di dalam <AppProvider>.');
  return v;
}
