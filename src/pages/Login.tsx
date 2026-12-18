import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, User, ChevronDown } from "lucide-react";
import { supabase } from "../lib/supabase";

const translations = {
  en: {
    panelTitle: "DEMAND PLANNER REPORTING", panelSubtitle: "Great Giant Foods",
    heroTitle: "Accurate plans, protected stock.",
    heroSubtitle: "Monitor stock conditions, balancing across warehouses, and forecast accuracy in one place.",
    signInTitle: "Sign in to your account", signInSubtitle: "Sign in to manage data and monitor stock.",
    usernameLabel: "Username", usernamePlaceholder: "Enter your username",
    passwordLabel: "Password", passwordPlaceholder: "Enter your password",
    loginButton: "Login", signingIn: "Signing In...",
    noAccount: "Don't have an account?", createAccount: "Create Account",
    forgotPassword: "Forgot password?", resetPassword: "Reset Password",
  },
  id: {
    panelTitle: "DEMAND PLANNER REPORTING", panelSubtitle: "Great Giant Foods",
    heroTitle: "Rencana akurat, stok terlindungi.",
    heroSubtitle: "Pantau kondisi stok, pemerataan antar gudang, dan akurasi forecast dalam satu tempat.",
    signInTitle: "Masuk ke akun Anda", signInSubtitle: "Masuk untuk mengelola data dan memantau stok.",
    usernameLabel: "Nama Pengguna", usernamePlaceholder: "Masukkan nama pengguna",
    passwordLabel: "Kata Sandi", passwordPlaceholder: "Masukkan kata sandi",
    loginButton: "Masuk", signingIn: "Sedang Masuk...",
    noAccount: "Belum punya akun?", createAccount: "Daftar Akun",
    forgotPassword: "Lupa kata sandi?", resetPassword: "Reset Kata Sandi",
  },
};

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState<"id" | "en">("en");
  const t = translations[language];

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (loginError) throw loginError;
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat login.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-50 relative">
      <div className="absolute top-6 right-6 z-50">
        <div className="relative">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "id" | "en")}
            className="appearance-none bg-white border border-slate-300 text-slate-700 py-2 pl-4 pr-10 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-[#4A628A] focus:border-[#4A628A] text-sm cursor-pointer"
          >
            <option value="en">English</option>
            <option value="id">Indonesia</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500"><ChevronDown size={16} /></div>
        </div>
      </div>

      {/* LEFT PANEL */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#4A628A] relative overflow-hidden flex-col justify-between p-12 text-white">
        <div className="relative z-10 flex items-center gap-4">
          <img src="/ggf-logo.png" alt="Great Giant Foods" className="h-14 w-auto object-contain brightness-0 invert" />
          <div className="border-l border-white/30 pl-4">
            <h1 className="font-bold text-xl tracking-wider">{t.panelTitle}</h1>
            <p className="text-sm text-blue-100 mt-1">{t.panelSubtitle}</p>
          </div>
        </div>
        <div className="relative z-10 max-w-lg mb-20">
          <h2 className="text-5xl font-bold leading-tight mb-6">{t.heroTitle}</h2>
          <p className="text-blue-100 text-lg leading-relaxed">{t.heroSubtitle}</p>
        </div>
        <div className="relative z-10 text-sm text-blue-100">Warehouse & Distribution - Dept.</div>
      </div>

      {/* RIGHT PANEL */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white p-8 sm:p-10 rounded-2xl shadow-xl border border-slate-100">
          <div className="mb-8">
            {/* Logo hanya di HP/tablet; di layar lebar logo sudah ada di panel kiri */}
            <img src="/ggf-logo.png" alt="Great Giant Foods" className="lg:hidden h-16 w-auto object-contain mb-6" />
            <h2 className="text-3xl font-bold text-slate-800 mb-2">{t.signInTitle}</h2>
            <p className="text-slate-500 text-sm">{t.signInSubtitle}</p>
          </div>

          {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-2">{t.usernameLabel}</label>
              <div className="relative">
                <User size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input id="email" type="text" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.usernamePlaceholder} required className="w-full h-12 pl-12 pr-4 rounded-lg border border-slate-200 bg-white text-slate-800 outline-none transition focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20" />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-2">{t.passwordLabel}</label>
              <div className="relative">
                <LockKeyhole size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordPlaceholder} required className="w-full h-12 pl-12 pr-12 rounded-lg border border-slate-200 bg-white text-slate-800 outline-none transition focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="w-full h-12 flex items-center justify-center gap-2 rounded-lg bg-[#4A628A] text-white font-semibold transition hover:bg-[#394F73] disabled:opacity-60 disabled:cursor-not-allowed mt-2">
              {loading ? t.signingIn : t.loginButton}
            </button>
          </form>

          <div className="mt-8 text-center text-sm space-y-3">
            <p className="text-slate-500">
              {t.noAccount}{" "}
              <Link to="/register" className="font-semibold text-[#4A628A] hover:underline">{t.createAccount}</Link>
            </p>
            <p className="text-slate-500">
              {t.forgotPassword}{" "}
              <Link to="/forgot-password" className="font-semibold text-[#4A628A] hover:underline">{t.resetPassword}</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}