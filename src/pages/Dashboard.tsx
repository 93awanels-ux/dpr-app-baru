
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../supabase";

import {
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  TrendingUp,
  Upload,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Activity,
  Bell,
  UserCircle,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

// ======================================================
// MENU SIDEBAR
// ======================================================

const menuItems = [
  {
    name: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Monitoring Stok",
    path: "/monitoring-stok",
    icon: Package,
  },
  {
    name: "Pemerataan Stok",
    path: "/pemerataan-stok",
    icon: ArrowLeftRight,
  },
  {
    name: "Forecast Deviasi",
    path: "/forecast-deviasi",
    icon: TrendingUp,
  },
  {
    name: "Unggah Data",
    path: "/unggah-data",
    icon: Upload,
  },
];

// ======================================================
// DUMMY DATA GRAFIK
// ======================================================

const chartData = [
  { month: "Jan", forecast: 1200, actual: 1100 },
  { month: "Feb", forecast: 1400, actual: 1350 },
  { month: "Mar", forecast: 1600, actual: 1500 },
  { month: "Apr", forecast: 1300, actual: 1250 },
  { month: "Mei", forecast: 1800, actual: 1750 },
  { month: "Jun", forecast: 2000, actual: 1900 },
  { month: "Jul", forecast: 1700, actual: 1650 },
  { month: "Agu", forecast: 2200, actual: 2100 },
  { month: "Sep", forecast: 1900, actual: 1850 },
  { month: "Okt", forecast: 2300, actual: 2200 },
  { month: "Nov", forecast: 2100, actual: 2050 },
  { month: "Des", forecast: 2500, actual: 2400 },
];

// ======================================================
// STATISTIC CARD
// ======================================================

type StatCardProps = {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
};

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  bgColor,
}: StatCardProps) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md transition">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">
            {title}
          </p>

          <h3 className="text-3xl font-bold text-gray-800 mt-3">
            {value}
          </h3>

          <p className="text-xs text-gray-400 mt-2">
            {subtitle}
          </p>
        </div>

        <div className={`p-4 rounded-xl ${bgColor}`}>
          <Icon size={25} className={color} />
        </div>
      </div>
    </div>
  );
}

// ======================================================
// DASHBOARD COMPONENT
// ======================================================

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Logout Supabase
  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Gagal logout: " + error.message);
      setLoggingOut(false);
      return;
    }

    navigate("/", { replace: true });
  };

  // Active menu
  const isActive = (path: string) => {
    return location.pathname === path;
  };

  // Navigation
  const handleNavigation = (path: string) => {
    navigate(path);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">

      {/* ==================================================
          DESKTOP SIDEBAR
      ================================================== */}

      <aside className="hidden md:flex w-64 bg-[#4A628A] text-white flex-col fixed inset-y-0 left-0 z-40">

        {/* Logo */}
        <div className="px-6 py-7 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="bg-white/15 p-2.5 rounded-xl">
              <Package size={26} />
            </div>

            <div>
              <h1 className="font-bold text-sm tracking-wide">
                DEMAND PLANNER
              </h1>

              <p className="text-xs text-blue-100 mt-1">
                Reporting System
              </p>
            </div>
          </div>
        </div>

        {/* Menu */}
        <nav className="flex-1 px-4 py-6 space-y-2">

          <p className="text-xs uppercase tracking-widest text-blue-200 px-3 mb-4">
            Main Menu
          </p>

          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);

            return (
              <button
                key={item.path}
                onClick={() => handleNavigation(item.path)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-white text-[#4A628A] shadow-sm"
                    : "text-blue-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon size={19} />
                {item.name}
              </button>
            );
          })}
        </nav>

        {/* Department Info */}
        <div className="p-5 border-t border-white/10">
          <p className="text-xs text-blue-200">
            Warehouse & Distribution
          </p>

          <p className="text-xs text-blue-200 mt-1">
            Department
          </p>
        </div>

      </aside>

      {/* ==================================================
          MOBILE SIDEBAR OVERLAY
      ================================================== */}

      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50">

          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />

          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-[#4A628A] text-white p-5 shadow-xl">

            <div className="flex items-center justify-between mb-8">
              <h2 className="font-bold tracking-wide">
                DEMAND PLANNER
              </h2>

              <button onClick={() => setMobileMenuOpen(false)}>
                <X size={23} />
              </button>
            </div>

            <nav className="space-y-2">
              {menuItems.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.path}
                    onClick={() => handleNavigation(item.path)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm ${
                      isActive(item.path)
                        ? "bg-white text-[#4A628A]"
                        : "text-blue-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon size={19} />
                    {item.name}
                  </button>
                );
              })}
            </nav>

          </aside>
        </div>
      )}

      {/* ==================================================
          MAIN CONTENT
      ================================================== */}

      <div className="flex-1 min-w-0 md:ml-64">

        {/* TOP BAR */}
        <header className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-5 md:px-8 sticky top-0 z-30">

          <div className="flex items-center gap-3">

            <button
              className="md:hidden text-gray-600"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={25} />
            </button>

            <div>
              <h2 className="text-lg md:text-xl font-bold text-gray-800">
                Dashboard
              </h2>

              <p className="text-xs text-gray-400 hidden sm:block">
                Demand Planner Reporting Overview
              </p>
            </div>

          </div>

          <div className="flex items-center gap-3 md:gap-5">

            <button
              className="relative text-gray-500 hover:text-[#4A628A]"
              aria-label="Notifikasi"
            >
              <Bell size={21} />

              <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-gray-600">
              <UserCircle size={25} />
              <span className="text-sm font-medium">
                Administrator
              </span>
            </div>

            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex items-center gap-2 bg-[#4A628A] hover:bg-[#394F73] text-white px-3 md:px-4 py-2.5 rounded-lg text-sm font-medium transition disabled:opacity-60"
            >
              <LogOut size={17} />

              <span className="hidden sm:inline">
                {loggingOut ? "Logging out..." : "Logout"}
              </span>
            </button>

          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="p-5 md:p-8 pb-24 md:pb-8">

          {/* Welcome */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-800">
              Welcome to Dashboard
            </h1>

            <p className="text-sm text-gray-500 mt-2">
              Berikut ringkasan kondisi inventory dan forecast saat ini.
            </p>
          </div>

          {/* ==================================================
              STATISTIC CARDS
          ================================================== */}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">

            <StatCard
              title="Stok Aman"
              value="5"
              subtitle="Material dalam kondisi aman"
              icon={CheckCircle2}
              color="text-green-600"
              bgColor="bg-green-50"
            />

            <StatCard
              title="Stok Waspada"
              value="1"
              subtitle="Material perlu diperhatikan"
              icon={AlertTriangle}
              color="text-yellow-600"
              bgColor="bg-yellow-50"
            />

            <StatCard
              title="Stok Kritis"
              value="2"
              subtitle="Material perlu tindakan segera"
              icon={AlertCircle}
              color="text-red-600"
              bgColor="bg-red-50"
            />

            <StatCard
              title="Akurasi Forecast"
              value="96.4%"
              subtitle="Forecast accuracy"
              icon={Activity}
              color="text-[#4A628A]"
              bgColor="bg-blue-50"
            />

          </div>

          {/* ==================================================
              BAR CHART
          ================================================== */}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-7">

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">

              <div>
                <h3 className="text-lg font-bold text-gray-800">
                  Forecast vs Actual
                </h3>

                <p className="text-sm text-gray-400 mt-1">
                  Perbandingan forecast dan actual per bulan
                </p>
              </div>

              <div className="bg-blue-50 text-[#4A628A] px-4 py-2 rounded-lg text-xs font-semibold w-fit">
                Tahun 2026
              </div>

            </div>

            <div className="w-full h-[320px] md:h-[380px]">

              <ResponsiveContainer width="100%" height="100%">

                <BarChart
                  data={chartData}
                  margin={{
                    top: 10,
                    right: 10,
                    left: 0,
                    bottom: 5,
                  }}
                  barGap={4}
                >

                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                  />

                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#9CA3AF", fontSize: 12 }}
                  />

                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#9CA3AF", fontSize: 12 }}
                  />

                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E5E7EB",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
                    }}
                  />

                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{
                      paddingBottom: "20px",
                      fontSize: "12px",
                    }}
                  />

                  <Bar
                    dataKey="forecast"
                    name="Forecast"
                    fill="#4A628A"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />

                  <Bar
                    dataKey="actual"
                    name="Actual"
                    fill="#8FA6C8"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />

                </BarChart>

              </ResponsiveContainer>

            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 text-center text-xs text-gray-400">
            © {new Date().getFullYear()} Demand Planner Reporting
            - Warehouse & Distribution Dept.
          </div>

        </main>
      </div>

      {/* ==================================================
          MOBILE BOTTOM NAVIGATION
      ================================================== */}

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg">

        <div className="flex items-center justify-around px-1 py-2">

          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);

            return (
              <button
                key={item.path}
                onClick={() => handleNavigation(item.path)}
                className={`flex flex-col items-center justify-center gap-1 flex-1 py-2 transition ${
                  active
                    ? "text-[#4A628A]"
                    : "text-gray-400 hover:text-[#4A628A]"
                }`}
              >
                <Icon size={21} />

                <span className="text-[9px] font-medium text-center leading-tight">
                  {item.name}
                </span>
              </button>
            );
          })}

        </div>

      </nav>

    </div>
  );
}
