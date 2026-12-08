import { useMemo, useRef, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { toJpeg } from 'html-to-image'
import { jsPDF } from 'jspdf'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Package, Warehouse, ChartNoAxesCombined, Upload,
  Search, ChevronDown, Menu, LogOut, Moon, Sun, Loader2
} from 'lucide-react'
import { supabase } from '../lib/supabase'

/* ============================== TIPE DATA ============================== */

type Lang = 'id' | 'en'
type Level = 'safe' | 'caution' | 'critical'
type Stage = 0 | 1 | 2

export interface StockRow { material: string; description: string; uom: string; site: string; warehouse: string; qty: number; }
export interface MonthlyRow { material: string; site: string; warehouse: string; month: string; qty: number; }
export interface ProcurementRow { material: string; site: string; prNo?: string; prQty?: number; poNo?: string; poQty?: number; }
export interface TeamMapRow { site: string; warehouse: string; team: string; }
export interface DashboardData { sites: string[]; stock: StockRow[]; forecast: MonthlyRow[]; actual: MonthlyRow[]; procurement: ProcurementRow[]; teamMap: TeamMapRow[]; }

interface Mat { code: string; desc: string; stock: number; shortage: number; hab: Date | null; level: Level; stage: Stage; }
interface AccMonth { label: string; fc: number; re: number; dev: number; acc: number; has: boolean; }

/* ============================== TEKS ============================== */

const TXT = {
  id: {
    title: 'Dashboard',
    info: 'Ringkasan seluruh gudang per {date}.',
    site: 'Site', allSites: 'Semua site', period: 'Periode forecast', export: 'Unduh', pickFormat: 'Pilih format…',
    updated: 'Data diperbarui', critBanner: '{n} barang berstok kritis', critSub: '{n} di antaranya belum memiliki PR.',
    noCrit: 'Tidak ada barang berstok kritis', noCritSub: 'Seluruh barang berada pada kondisi aman atau waspada.',
    safe: 'Barang stok aman', caution: 'Barang stok waspada', critical: 'Barang stok kritis',
    accuracy: 'Rata-rata akurasi forecast', units: 'Unit perlu didatangkan',
    stockStatus: 'Status stok', safeS: 'Aman', cautionS: 'Waspada', criticalS: 'Kritis',
    statusNote: 'Aman: stok di atas safety stok + sisa forecast. Waspada: selisih maksimal 5%. Kritis: stok di bawahnya.',
    critTitle: 'Kondisi stok kritis', critSubTitle: 'Jumlah line berdasarkan posisi pengadaan.',
    stage0: 'PR belum terbit', stage1: 'PR terbit & belum PO', stage2: 'PO terbit / menunggu barang',
    line: 'line', urgent: 'Barang paling mendesak', urgentSub: 'Diurutkan dari estimasi habis paling dekat.',
    daysLeft: 'hari lagi', toSupply: 'unit perlu didatangkan',
    accTitle: 'Akurasi rencana vs realisasi', avg6: 'Rata-rata akurasi 6 bulan',
    team: 'Bagian / user pembuat forecast', allTeams: 'Semua bagian',
    forecast: 'Forecast', actual: 'Realisasi', devNote: 'Persentase di atas batang = deviasi',
    accMonthly: 'Akurasi forecast per bulan (%)', source: 'Sumber data', monitoring: 'Monitoring Stok', deviation: 'Forecast Deviasi',
    empty: 'Belum ada data. Unggah data terlebih dahulu.', loading: 'Memuat data dari server...',
    menu: { dashboard: 'Dashboard', monitoring: 'Monitoring Stok', balancing: 'Pemerataan Stok', deviation: 'Forecast Deviasi', upload: 'Unggah Data', logout: 'Logout' },
  },
  en: {
    title: 'Dashboard', info: 'Summary of all warehouses as of {date}.', site: 'Site', allSites: 'All sites',
    period: 'Forecast period', export: 'Export', pickFormat: 'Choose format…', updated: 'Data updated',
    critBanner: '{n} items with critical stock', critSub: '{n} of them have no PR yet.', noCrit: 'No items with critical stock',
    noCritSub: 'All items are safe or caution.', safe: 'Items with safe stock', caution: 'Items with caution stock',
    critical: 'Items with critical stock', accuracy: 'Average forecast accuracy', units: 'Units to be supplied',
    stockStatus: 'Stock status', safeS: 'Safe', cautionS: 'Caution', criticalS: 'Critical',
    statusNote: 'Safe: stock above safety + remaining. Caution: within 5%. Critical: below it.',
    critTitle: 'Critical stock condition', critSubTitle: 'Lines by procurement position.',
    stage0: 'PR not yet issued', stage1: 'PR issued & no PO', stage2: 'PO issued / awaiting goods',
    line: 'line', urgent: 'Most urgent items', urgentSub: 'Sorted by nearest stock-out.',
    daysLeft: 'days left', toSupply: 'units to supply', accTitle: 'Plan vs actual accuracy', avg6: '6-month average accuracy',
    team: 'Forecast creator', allTeams: 'All teams', forecast: 'Forecast', actual: 'Actual',
    devNote: 'Percentage above bars = deviation', accMonthly: 'Forecast accuracy per month (%)',
    source: 'Data source', monitoring: 'Stock Monitoring', deviation: 'Forecast Deviation',
    empty: 'No data yet. Upload data first.', loading: 'Loading data from server...',
    menu: { dashboard: 'Dashboard', monitoring: 'Stock Monitoring', balancing: 'Stock Balancing', deviation: 'Forecast Deviation', upload: 'Upload Data', logout: 'Logout' },
  },
} as const

/* ============================== WARNA & FUNGSI BANTU ============================== */

const C = { navy: '#4A628A', ink: '#2F3640', mute: '#6B7280', line: '#E5E7EB', okFill: '#8CCBA9', warnFill: '#F3D27A', badFill: '#EE9BA2', teal: '#6FA3A1', gray: '#D5D9E0', blue: '#5B7DB1', okBg: '#D1E7DD', okTx: '#0F5132', warnBg: '#FFF3CD', warnTx: '#664D03', badBg: '#F8D7DA', badTx: '#842029' }
const DAY = 864e5
const sum = (a: number[]) => a.reduce((t, x) => t + x, 0)
const pad = (n: number) => String(n).padStart(2, '0')
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)

function largestRemainder(values: number[]): number[] {
  const total = sum(values); if (!total) return values.map(() => 0)
  const raw = values.map((v) => (v / total) * 100); const floor = raw.map(Math.floor)
  const left = 100 - sum(floor)
  raw.map((v, i) => [v - floor[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, left).forEach(([, i]) => { floor[i] += 1 })
  return floor
}
function saveDataUrl(url: string, name: string) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove() }

/* ============================== PERHITUNGAN ============================== */

function computeMaterials(data: DashboardData, site: string, months: string[], today: Date): Mat[] {
  const inSite = (s: string) => site === 'all' || s === site
  const set = new Set(months)
  const first = months[0]; const last = months[months.length - 1]
  const start = new Date(+first.slice(0, 4), +first.slice(5, 7) - 1, 1)
  const end = new Date(+last.slice(0, 4), +last.slice(5, 7), 0)
  const totalDays = Math.round((+end - +start) / DAY) + 1
  const sod = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const elapsed = Math.max(0, Math.min(Math.round((+sod - +start) / DAY) + 1, totalDays))

  const stock = new Map<string, { desc: string; qty: number }>()
  for (const r of data.stock) {
    if (!inSite(r.site)) continue
    const cur = stock.get(r.material)
    if (cur) cur.qty += r.qty; else stock.set(r.material, { desc: r.description || r.material, qty: r.qty })
  }
  const aggregate = (rows: MonthlyRow[]) => {
    const m = new Map<string, number>()
    for (const r of rows) { if (inSite(r.site) && set.has(r.month.slice(0, 7))) m.set(r.material, (m.get(r.material) ?? 0) + r.qty) }
    return m
  }
  const fc = aggregate(data.forecast); const ac = aggregate(data.actual)
  const stage = new Map<string, Stage>()
  for (const r of data.procurement) {
    if (!inSite(r.site)) continue
    const s: Stage = r.poNo ? 2 : r.prNo ? 1 : 0
    stage.set(r.material, Math.max(stage.get(r.material) ?? 0, s) as Stage)
  }
  const out: Mat[] = []
  stock.forEach((s, code) => {
    const fb = fc.get(code) ?? 0; const real = ac.get(code) ?? 0
    const remaining = fb - real; const safety = fb / months.length / 2
    const limit = safety + Math.max(0, remaining)
    const rate = Math.max(fb / totalDays, elapsed > 0 ? real / elapsed : 0)
    const hab = rate > 0 ? new Date(+today + (s.qty / rate) * DAY) : null
    const level: Level = s.qty > limit * 1.05 ? 'safe' : s.qty >= limit * 0.95 ? 'caution' : 'critical'
    out.push({ code, desc: s.desc, stock: s.qty, shortage: Math.max(0, limit - s.qty), hab, level, stage: stage.get(code) ?? 0 })
  })
  return out
}

function computeAccuracy(data: DashboardData, site: string, team: string, today: Date, lang: Lang): AccMonth[] {
  const teamOf = new Map<string, string>(); data.teamMap.forEach((t) => teamOf.set(`${t.site}|${t.warehouse}`, t.team))
  const ok = (r: MonthlyRow) => (site === 'all' || r.site === site) && (team === 'all' || (teamOf.get(`${r.site}|${r.warehouse}`) ?? 'Tidak diketahui') === team)
  const F = data.forecast.filter(ok); const mats = new Set(F.map((r) => r.material)); const A = data.actual.filter((r) => ok(r) && mats.has(r.material))
  const locale = lang === 'id' ? 'id-ID' : 'en-US'
  return [-6, -5, -4, -3, -2, -1].map((n) => {
    const d = addMonths(today, n); const key = monthKey(d)
    const f = new Map<string, number>(); const a = new Map<string, number>()
    F.forEach((r) => { if (r.month.slice(0, 7) === key) f.set(r.material, (f.get(r.material) ?? 0) + r.qty) })
    A.forEach((r) => { if (r.month.slice(0, 7) === key) a.set(r.material, (a.get(r.material) ?? 0) + r.qty) })
    const accs: number[] = []
    mats.forEach((code) => { const re = a.get(code) ?? 0; if (re > 0) accs.push(Math.max(0, 1 - Math.abs(re - (f.get(code) ?? 0)) / re)) })
    const fcTotal = sum([...f.values()]); const reTotal = sum([...a.values()])
    const label = d.toLocaleDateString(locale, { month: 'short' })
    return { label: label.charAt(0).toUpperCase() + label.slice(1), fc: fcTotal, re: reTotal, dev: fcTotal ? Math.round(((reTotal - fcTotal) / fcTotal) * 100) : 0, acc: accs.length ? sum(accs) / accs.length : 0, has: accs.length > 0 }
  })
}

/* ============================== KOMPONEN KECIL ============================== */

function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const ICONS: Record<string, ReactNode> = {
    ok: (<><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>),
    warn: (<><path d="M12 4 2.5 20h19z" /><path d="M12 10v4M12 17v.5" /></>),
    crit: (<><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M12 8v5M12 16v.5" /></>),
    target: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
    box: (<><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>)
  }
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
}
function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.05)] md:px-[18px] ${className}`}>{children}</section>
}
function Kpi({ icon, value, label, bg, tx }: { icon: string; value: string; label: string; bg: string; tx: string }) {
  return <Card className="flex items-center gap-3.5 transition hover:-translate-y-0.5 hover:shadow-md"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: bg, color: tx }}><Icon name={icon} /></span><div><div className="text-[26px] font-semibold leading-tight text-slate-800 dark:text-white">{value}</div><div className="text-[13px] text-[#6B7280] dark:text-slate-400">{label}</div></div></Card>
}
function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'bad'; children: ReactNode }) {
  const cls = tone === 'ok' ? 'bg-[#D1E7DD] text-[#0F5132] dark:bg-emerald-900/30 dark:text-emerald-400' : tone === 'warn' ? 'bg-[#FFF3CD] text-[#664D03] dark:bg-amber-900/30 dark:text-amber-400' : 'bg-[#F8D7DA] text-[#842029] dark:bg-rose-900/30 dark:text-rose-400'
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>
}
function InfoTip({ text }: { text: string }) {
  return <span className="group relative inline-flex"><button type="button" aria-label="Info" className="grid h-5 w-5 place-items-center rounded-full border-[1.5px] border-[#4A628A] dark:border-slate-400 font-serif text-xs font-semibold italic text-[#4A628A] dark:text-slate-400 hover:bg-[#4A628A] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4A628A]">i</button><span className="pointer-events-none absolute left-0 top-7 z-20 hidden w-[min(420px,80vw)] rounded-lg border border-[#E5E7EB] dark:border-slate-600 bg-white dark:bg-slate-800 p-3 text-[12.5px] font-normal normal-case leading-snug tracking-normal text-[#2F3640] dark:text-slate-200 shadow-lg group-focus-within:block group-hover:block">{text}</span></span>
}
function DevPill(p: any) {
  const v = Number(p.value); const bad = Math.abs(v) > 10; const cx = Number(p.x) - 1
  return <g><rect x={cx - 22} y={4} width={44} height={18} rx={9} fill={bad ? C.badBg : C.okBg} /><text x={cx} y={17} textAnchor="middle" fontSize={11} fontWeight={600} fill={bad ? C.badTx : C.okTx}>{v > 0 ? '+' : ''}{v}%</text></g>
}
const selectCls = 'h-10 rounded-lg border border-[#D5DAE1] dark:border-slate-600 bg-white dark:bg-slate-700 px-3 text-sm text-[#2F3640] dark:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4A628A]'

/* ============================== SIDEBAR ============================== */

function Sidebar({ lang }: { lang: Lang }) {
  const navigate = useNavigate(); const location = useLocation(); const [hovered, setHovered] = useState(false)
  const t = TXT[lang]
  const menuItems = [
    { name: t.menu.dashboard, path: '/dashboard', icon: LayoutDashboard },
    { name: t.menu.monitoring, path: '/monitoring-stok', icon: Package },
    { name: t.menu.balancing, path: '/pemerataan-stok', icon: Warehouse },
    { name: t.menu.deviation, path: '/forecast-deviasi', icon: ChartNoAxesCombined },
    { name: t.menu.upload, path: '/unggah-data', icon: Upload },
  ]
  const handleLogout = async () => { await supabase.auth.signOut(); navigate('/', { replace: true }) }
  return (
    <aside onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} className={`fixed left-0 top-0 z-50 h-screen bg-[#4A628A] dark:bg-slate-800 text-white transition-all duration-300 ease-in-out ${hovered ? 'w-64' : 'w-[76px]'} flex flex-col shadow-xl`}>
      <div className="h-20 flex items-center justify-center border-b border-white/10 px-3 overflow-hidden"><img src="/ggf-logo.png" alt="Great Giant Foods" className={`object-contain transition-all duration-300 ${hovered ? 'w-48' : 'w-12'} brightness-0 invert`} /></div>
      <nav className="flex-1 py-6 px-3 space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon; const active = location.pathname === item.path
          return (
            <button key={item.path} onClick={() => navigate(item.path)} title={!hovered ? item.name : ''} className={`w-full flex items-center gap-4 rounded-xl px-3 py-3 transition-all ${active ? 'bg-white text-[#4A628A] shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={21} className="shrink-0" /><span className={`text-sm font-medium whitespace-nowrap transition-all duration-200 ${hovered ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>{item.name}</span>
            </button>
          )
        })}
      </nav>
      <div className="p-3 border-t border-white/10">
        <button onClick={handleLogout} title={!hovered ? 'Logout' : ''} className="w-full flex items-center gap-4 px-3 py-3 rounded-xl text-white/80 hover:bg-white/10 hover:text-white">
          <LogOut size={21} className="shrink-0" /><span className={`text-sm whitespace-nowrap transition-all ${hovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'}`}>{t.menu.logout}</span>
        </button>
      </div>
    </aside>
  )
}

/* ============================== TOP BAR ============================== */

function TopBar({ lang, setLang, isDark, toggleTheme }: { lang: Lang, setLang: (l: Lang) => void, isDark: boolean, toggleTheme: () => void }) {
  const t = TXT[lang]
  return (
    <header className="h-[76px] bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-6 lg:px-8 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#4A628A] flex items-center justify-center shrink-0">
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><rect x="7" y="16" width="4" height="9" rx="1.5" fill="#fff" /><rect x="14" y="10" width="4" height="15" rx="1.5" fill="#fff" /><rect x="21" y="6" width="4" height="19" rx="1.5" fill="#fff" /></svg>
        </div>
        <div><h1 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">DEMAND PLANNER REPORTING</h1><p className="text-xs text-slate-400 dark:text-slate-400">Warehouse & Distribution - Dept.</p></div>
      </div>
      <div className="flex items-center gap-3 md:gap-4">
        <div className="hidden lg:flex items-center gap-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md px-3 py-1.5 text-xs text-slate-500 dark:text-slate-300">
          {t.updated}: {new Date().toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </div>
        <div className="relative">
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="appearance-none bg-transparent border border-slate-200 dark:border-slate-600 rounded-md py-1.5 pl-3 pr-8 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#4A628A] cursor-pointer">
            <option value="id">Bahasa Indonesia</option><option value="en">English</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500 dark:text-slate-400"><ChevronDown size={14} /></div>
        </div>
        <button onClick={toggleTheme} className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="flex items-center gap-2 border-l border-slate-200 dark:border-slate-600 pl-3 md:pl-4 cursor-pointer">
          <div className="w-8 h-8 rounded-full bg-[#4A628A] text-white flex items-center justify-center font-bold text-sm">A</div>
          <div className="hidden sm:block text-left"><p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-none">Admin</p></div>
          <ChevronDown size={14} className="text-slate-400" />
        </div>
      </div>
    </header>
  )
}

/* ============================== DASHBOARD PAGE ============================== */

export default function DashboardPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [lang, setLang] = useState<Lang>('id')
  const [isDark, setIsDark] = useState(false)

  useEffect(() => { if (document.documentElement.classList.contains('dark')) setIsDark(true) }, [])
  const toggleTheme = () => { setIsDark(!isDark); if (!isDark) document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark') }

  return (
    <div className="min-h-screen w-full bg-[#F5F7FB] dark:bg-slate-900 transition-colors duration-300">
      <div className="hidden md:block"><Sidebar lang={lang} /></div>
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button aria-label="Tutup menu" onClick={() => setMobileMenuOpen(false)} className="absolute inset-0 bg-black/40" />
          <div className="relative w-64 h-full bg-[#4A628A] dark:bg-slate-800 text-white p-5">
            <div className="flex items-center justify-between mb-8"><img src="/ggf-logo.png" alt="GGF" className="w-44 object-contain brightness-0 invert" /><button onClick={() => setMobileMenuOpen(false)} className="text-white">✕</button></div>
            <MobileMenu onNavigate={() => setMobileMenuOpen(false)} lang={lang} />
          </div>
        </div>
      )}
      <main className="w-full md:pl-[76px]">
        <div className="relative">
          <button onClick={() => setMobileMenuOpen(true)} className="md:hidden absolute left-4 top-5 z-40 text-slate-600 dark:text-slate-300" aria-label="Buka menu"><Menu size={23} /></button>
          <TopBar lang={lang} setLang={setLang} isDark={isDark} toggleTheme={toggleTheme} />
        </div>
        <div className="w-full px-0 sm:px-6 lg:px-8 py-7"><DashboardContent lang={lang} /></div>
      </main>
    </div>
  )
}

function MobileMenu({ onNavigate, lang }: { onNavigate: () => void, lang: Lang }) {
  const navigate = useNavigate(); const location = useLocation(); const t = TXT[lang]
  const menuItems = [
    { name: t.menu.dashboard, path: '/dashboard', icon: LayoutDashboard },
    { name: t.menu.monitoring, path: '/monitoring-stok', icon: Package },
    { name: t.menu.balancing, path: '/pemerataan-stok', icon: Warehouse },
    { name: t.menu.deviation, path: '/forecast-deviasi', icon: ChartNoAxesCombined },
    { name: t.menu.upload, path: '/unggah-data', icon: Upload },
  ]
  return (
    <nav className="space-y-2">
      {menuItems.map((item) => {
        const Icon = item.icon; const active = location.pathname === item.path
        return (
          <button key={item.path} onClick={() => { navigate(item.path); onNavigate() }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm ${active ? 'bg-white text-[#4A628A] font-semibold' : 'text-white/80 hover:bg-white/10'}`}>
            <Icon size={20} />{item.name}
          </button>
        )
      })}
    </nav>
  )
}

/* ============================== KONTEN DASHBOARD (INTEGRASI SUPABASE) ============================== */

function DashboardContent({ lang }: { lang: Lang }) {
  const t = TXT[lang]
  const locale = lang === 'id' ? 'id-ID' : 'en-US'
  const today = useMemo(() => new Date(), [])
  const months = useMemo(() => [monthKey(today)], [today])

  const [site, setSite] = useState('all')
  const [team, setTeam] = useState('all')
  const [exporting, setExporting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dataset, setDataset] = useState<DashboardData | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  // FETCH DATA FROM SUPABASE
  useEffect(() => {
    async function fetchData() {
      setLoading(true)
      try {
        const [stockRes, fcRes, actRes, procRes, matRes, siteRes] = await Promise.all([
          supabase.from('stock_snapshots').select('*'),
          supabase.from('forecasts').select('*'),
          supabase.from('actuals').select('*'),
          supabase.from('procurement').select('*'),
          supabase.from('materials').select('*'),
          supabase.from('sites').select('*'),
        ])

        const materialsMap = new Map((matRes.data || []).map(m => [m.code, m.description]))
        
        setDataset({
          sites: (siteRes.data || []).map(s => s.code),
          stock: (stockRes.data || []).map(r => ({
            material: r.material_code, description: materialsMap.get(r.material_code) || '', uom: 'PCS',
            site: r.site_code, warehouse: r.warehouse_code, qty: r.qty
          })),
          forecast: (fcRes.data || []).map(r => ({
            material: r.material_code, site: r.site_code, warehouse: r.warehouse_code, month: r.month, qty: r.qty
          })),
          actual: (actRes.data || []).map(r => ({
            material: r.material_code, site: r.site_code, warehouse: r.warehouse_code, month: r.month, qty: r.qty
          })),
          procurement: (procRes.data || []).map(r => ({
            material: r.material_code, site: r.site_code, prNo: r.pr_no, poNo: r.po_no
          })),
          teamMap: [] // Kosongkan dulu, karena tabel team_map belum ada datanya
        })
      } catch (err) {
        console.error('Error fetching data:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const nf = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }), [locale])
  const fmt = (n: number) => nf.format(Math.round(n))
  const dateFmt = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  const monthLabel = (m: string) => { const s = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString(locale, { month: 'short', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1) }
  const periodLabel = months.length > 1 ? `${monthLabel(months[0])} - ${monthLabel(months[months.length - 1])}` : monthLabel(months[0])

  const mats = useMemo(() => dataset ? computeMaterials(dataset, site, months, today) : [], [dataset, site, months, today])
  const teams = useMemo(() => dataset ? [...new Set(dataset.forecast.map(f => f.site))] : [], [dataset])
  const teamSel = teams.includes(team) ? team : 'all'
  const acc = useMemo(() => dataset ? computeAccuracy(dataset, site, teamSel, today, lang) : [], [dataset, site, teamSel, today, lang])

  const counts = { safe: mats.filter(m => m.level === 'safe').length, caution: mats.filter(m => m.level === 'caution').length, critical: mats.filter(m => m.level === 'critical').length }
  const pct = largestRemainder([counts.safe, counts.caution, counts.critical])
  const critical = mats.filter(m => m.level === 'critical')
  const noPr = critical.filter(m => m.stage === 0).length
  const withData = acc.filter(m => m.has)
  const avgAcc = withData.length ? sum(withData.map(m => m.acc)) / withData.length : 0
  const units = sum(mats.map(m => m.shortage))
  const urgent = [...critical].sort((a, b) => (a.hab ? +a.hab : Infinity) - (b.hab ? +b.hab : Infinity)).slice(0, 5)
  const stages: { label: string; stage: Stage; color: string }[] = [
    { label: t.stage0, stage: 0, color: C.badFill }, { label: t.stage1, stage: 1, color: C.warnFill }, { label: t.stage2, stage: 2, color: C.blue }
  ]
  const stageRows = stages.map(s => ({ ...s, items: critical.filter(m => m.stage === s.stage) }))
  const maxStage = Math.max(1, ...stageRows.map(s => s.items.length))
  const lo = Math.max(0, Math.floor(Math.min(...acc.map(m => m.acc)) * 10) / 10 - 0.1)
  const donut = [{ name: t.safeS, value: counts.safe, fill: C.okFill }, { name: t.cautionS, value: counts.caution, fill: C.warnFill }, { name: t.criticalS, value: counts.critical, fill: C.badFill }]
  const siteLabel = site === 'all' ? t.allSites : site

  async function exportAs(kind: 'pdf' | 'jpg') {
    const node = rootRef.current; if (!node) return; setExporting(true)
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    try {
      const url = await toJpeg(node, { quality: 0.95, pixelRatio: 2, backgroundColor: '#F3F4F6', fontEmbedCSS: '', filter: (n) => !(n instanceof HTMLElement && n.dataset.noExport !== undefined) })
      const name = `Dashboard_${siteLabel.replace(/\s+/g, '-')}_${monthKey(today)}`
      if (kind === 'jpg') { saveDataUrl(url, `${name}.jpg`) } 
      else { const w = node.scrollWidth; const h = node.scrollHeight; const pdf = new jsPDF({ orientation: w > h ? 'l' : 'p', unit: 'px', format: [w, h] }); pdf.addImage(url, 'JPEG', 0, 0, w, h); pdf.save(`${name}.pdf`) }
    } finally { setExporting(false) }
  }

  const source = (target: 'monitoring' | 'deviation', label: string) => (
    <p data-no-export className="mt-3 text-[12.5px] text-[#6B7280] dark:text-slate-400">{t.source}: <span className="text-[#4F73A8] dark:text-blue-400 underline">{label}</span></p>
  )

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-slate-500 dark:text-slate-400">
        <Loader2 className="w-10 h-10 animate-spin mb-4 text-[#4A628A] dark:text-blue-400" />
        <p>{t.loading}</p>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="min-h-full text-[14px] text-[#2F3640] dark:text-slate-200">
      {exporting && (
        <div className="mb-4 flex items-center gap-3 border-b-[3px] border-[#4A628A] pb-3.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#4A628A] text-white"><svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><rect x="7" y="16" width="4" height="9" rx="1.5" fill="#fff" /><rect x="14" y="10" width="4" height="15" rx="1.5" fill="#fff" /><rect x="21" y="6" width="4" height="19" rx="1.5" fill="#fff" /></svg></span>
          <div><div className="text-lg font-semibold tracking-wide">DEMAND PLANNER REPORTING</div><div className="text-xs text-[#6B7280] dark:text-slate-400">Warehouse &amp; Distribution - Dept.</div></div>
        </div>
      )}

      <div className="mb-3.5 flex items-center gap-2"><h1 className="text-base font-semibold uppercase tracking-wide">{t.title}</h1><span data-no-export><InfoTip text={t.info.replace('{date}', dateFmt(today))} /></span></div>

      <div data-no-export className="mb-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-[#6B7280] dark:text-slate-400">{t.site}
          <select className={selectCls} value={site} onChange={(e) => setSite(e.target.value)}><option value="all">{t.allSites}</option>{dataset?.sites.map((s) => (<option key={s} value={s}>{s}</option>))}</select>
        </label>
        <span className="rounded-full border border-[#E5E7EB] dark:border-slate-600 bg-[#F1F3F5] dark:bg-slate-800 px-2.5 py-1 text-xs text-[#6B7280] dark:text-slate-400">{t.period}: {periodLabel}</span>
        <label className="ml-auto flex flex-col gap-1 text-xs text-[#6B7280] dark:text-slate-400">{t.export}
          <select className={selectCls} value="" disabled={exporting} onChange={(e) => { const v = e.target.value; if (v === 'pdf' || v === 'jpg') void exportAs(v) }}><option value="">{t.pickFormat}</option><option value="pdf">PDF</option><option value="jpg">JPG</option></select>
        </label>
      </div>

      {mats.length === 0 ? (
        <Card><p className="text-[#6B7280] dark:text-slate-400">{t.empty}</p></Card>
      ) : (
        <>
          <div className="mb-3.5 flex items-center gap-3.5 rounded-xl px-4 py-3.5" style={critical.length ? { background: C.badBg, color: C.badTx } : { background: C.okBg, color: C.okTx }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/10"><Icon name={critical.length ? 'crit' : 'ok'} /></span>
            <div><b className="block text-[15px]">{critical.length ? t.critBanner.replace('{n}', String(critical.length)) : t.noCrit}</b><span className="text-[13px] opacity-85">{critical.length ? t.critSub.replace('{n}', String(noPr)) : t.noCritSub}</span></div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon="ok" value={fmt(counts.safe)} label={t.safe} bg={C.okBg} tx={C.okTx} />
            <Kpi icon="warn" value={fmt(counts.caution)} label={t.caution} bg={C.warnBg} tx={C.warnTx} />
            <Kpi icon="crit" value={fmt(counts.critical)} label={t.critical} bg={C.badBg} tx={C.badTx} />
            <Kpi icon="target" value={`${(avgAcc * 100).toFixed(1)}%`} label={t.accuracy} bg="#CFE2FF" tx="#084298" />
            <Kpi icon="box" value={fmt(units)} label={t.units} bg="#EAEEF5" tx={C.navy} />
          </div>

          <div className="mt-3.5 grid gap-3.5 lg:grid-cols-[minmax(280px,1fr)_2fr]">
            <Card>
              <h2 className="mb-2 text-base font-semibold">{t.stockStatus}</h2>
              <div className="flex flex-wrap items-center gap-4">
                <div className="relative h-[176px] w-[176px]">
                  <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={donut} dataKey="value" nameKey="name" innerRadius={55} outerRadius={80} paddingAngle={counts.safe + counts.caution + counts.critical > 0 ? 2 : 0} startAngle={90} endAngle={-270} stroke="none" /></PieChart></ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 grid place-content-center text-center"><div className="text-[26px] font-semibold leading-none">{pct[0]}%</div><div className="mt-1 text-xs text-[#6B7280] dark:text-slate-400">{t.safeS}</div></div>
                </div>
                <ul className="space-y-2 text-[13px]">
                  {[{ name: t.safeS, n: counts.safe, p: pct[0], c: C.okFill }, { name: t.cautionS, n: counts.caution, p: pct[1], c: C.warnFill }, { name: t.criticalS, n: counts.critical, p: pct[2], c: C.badFill }].map((x) => (
                    <li key={x.name} className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: x.c }} />{x.name} ({x.n}) · {x.p}%</li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-[12.5px] text-[#6B7280] dark:text-slate-400">{t.statusNote}</p>
              {source('monitoring', t.monitoring)}
            </Card>

            {critical.length > 0 && (
              <Card>
                <h2 className="text-base font-semibold">{t.critTitle}</h2><p className="mb-2 text-[#6B7280] dark:text-slate-400">{t.critSubTitle}</p>
                <div className="space-y-3">
                  {stageRows.map((s) => (
                    <div key={s.stage} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[190px_1fr_64px]">
                      <div className="text-[13px]">{s.label}<small className="block text-[11.5px] text-[#6B7280] dark:text-slate-400">{s.items.map((m) => m.desc).join(', ') || '-'}</small></div>
                      <div className="order-3 col-span-2 h-3.5 overflow-hidden rounded-full bg-[#F1F3F5] dark:bg-slate-700 sm:order-none sm:col-span-1"><div className="h-full rounded-full transition-all" style={{ width: `${(s.items.length / maxStage) * 100}%`, background: s.color }} /></div>
                      <div className="text-right text-xs text-[#6B7280] dark:text-slate-400"><b className="text-[#2F3640] dark:text-slate-200">{s.items.length}</b> {t.line}</div>
                    </div>
                  ))}
                </div>
                {source('monitoring', t.monitoring)}
              </Card>
            )}
          </div>

          {urgent.length > 0 && (
            <Card className="mt-3.5">
              <h2 className="text-base font-semibold">{t.urgent}</h2><p className="mb-1.5 text-[#6B7280] dark:text-slate-400">{t.urgentSub}</p>
              <ul>
                {urgent.map((m, i) => {
                  const days = m.hab ? Math.max(0, Math.ceil((+m.hab - +today) / DAY)) : null
                  return (
                    <li key={m.code} className="grid grid-cols-[28px_1fr_auto] items-center gap-3 border-t border-[#E5E7EB] dark:border-slate-700 py-2.5 first:border-t-0 md:grid-cols-[28px_1.4fr_1fr_1fr_auto]">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-[#EAEEF5] dark:bg-slate-700 text-xs font-semibold text-[#4A628A] dark:text-slate-300">{i + 1}</span>
                      <div>{m.desc}<small className="block text-xs text-[#6B7280] dark:text-slate-400">{m.code}</small></div>
                      <div className="hidden md:block"><b>{days === null ? '-' : `${days} ${t.daysLeft}`}</b><small className="block text-xs text-[#6B7280] dark:text-slate-400">{m.hab ? dateFmt(m.hab) : ''}</small></div>
                      <div className="hidden md:block"><b>{fmt(m.shortage)}</b><small className="block text-xs text-[#6B7280] dark:text-slate-400">{t.toSupply}</small></div>
                      <Badge tone={m.stage === 0 ? 'bad' : m.stage === 1 ? 'warn' : 'ok'}>{m.stage === 0 ? t.stage0 : m.stage === 1 ? t.stage1 : t.stage2}</Badge>
                    </li>
                  )
                })}
              </ul>
              {source('monitoring', t.monitoring)}
            </Card>
          )}

          <Card className="mt-3.5">
            <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="text-base font-semibold">{t.accTitle}</h2><p className="text-[#6B7280] dark:text-slate-400">{t.avg6}: <b className="text-[#2F3640] dark:text-slate-200">{(avgAcc * 100).toFixed(1)}%</b></p></div>
              <label data-no-export className="flex flex-col gap-1 text-xs text-[#6B7280] dark:text-slate-400">{t.team}
                <select className={selectCls} value={teamSel} onChange={(e) => setTeam(e.target.value)}><option value="all">{t.allTeams}</option>{teams.map((x) => (<option key={x} value={x}>{x}</option>))}</select>
              </label>
            </div>

            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={acc} margin={{ top: 30, right: 8, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid strokeDasharray="3 4" stroke={C.line} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.mute }} axisLine={false} tickLine={false} />
                  <YAxis width={52} tick={{ fontSize: 11, fill: C.mute }} axisLine={false} tickLine={false} tickFormatter={(v: number) => nf.format(v)} />
                  <Tooltip formatter={(v: unknown) => nf.format(Number(v))} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
                  <Bar dataKey="fc" name={t.forecast} fill={C.gray} radius={[4, 4, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="re" name={t.actual} fill={C.teal} radius={[4, 4, 0, 0]} maxBarSize={38}><LabelList dataKey="dev" content={(p: unknown) => <DevPill {...(p as object)} />} /></Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6B7280] dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: C.gray }} />{t.forecast}</span>
              <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: C.teal }} />{t.actual}</span>
              <span>{t.devNote}</span>
            </div>

            <h3 className="mb-1 mt-4 text-[13px] font-semibold">{t.accMonthly}</h3>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={acc} margin={{ top: 26, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 4" stroke={C.line} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.mute }} axisLine={false} tickLine={false} />
                  <YAxis width={52} domain={[lo, 1]} tick={{ fontSize: 11, fill: C.mute }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
                  <Tooltip formatter={(v: unknown) => `${(Number(v) * 100).toFixed(1)}%`} />
                  <Area type="monotone" dataKey="acc" name={t.accuracy} stroke={C.blue} strokeWidth={2.5} fill={C.blue} fillOpacity={0.1} dot={{ r: 5, fill: '#FFFFFF', stroke: C.blue, strokeWidth: 2.5 }} activeDot={{ r: 6, fill: '#FFFFFF', stroke: C.blue, strokeWidth: 2.5 }}>
                    <LabelList dataKey="acc" position="top" formatter={(v: unknown) => `${(Number(v) * 100).toFixed(1)}%`} style={{ fontSize: 11, fontWeight: 600, fill: C.ink }} />
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {source('deviation', t.deviation)}
          </Card>
        </>
      )}
    </div>
  )
}