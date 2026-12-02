
import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "../supabase";

import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  AlertCircle,
  Loader2,
  Warehouse,
} from "lucide-react";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        throw error;
      }

      navigate("/dashboard", { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat login.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-gray-50">

      {/* LEFT SIDE - BRANDING */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#4A628A] text-white flex-col justify-between p-12 xl:p-16 relative overflow-hidden">

        {/* Background Decoration */}
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-white/5" />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="bg-white/15 p-3 rounded-xl">
              <Warehouse size={30} />
            </div>
            <span className="text-sm font-semibold tracking-widest">
              DPR SYSTEM
            </span>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <div className="w-16 h-1 bg-white/70 rounded-full mb-8" />

          <h1 className="text-4xl xl:text-5xl font-bold leading-tight tracking-wide">
            DEMAND PLANNER REPORTING
          </h1>

          <p className="text-lg text-blue-100 mt-6 tracking-wide">
            Warehouse & Distribution - Dept.
          </p>

          <p className="text-sm text-blue-100/70 mt-10 leading-relaxed">
            Integrated Demand Planning, Inventory Monitoring,
            and Procurement Reporting System.
          </p>
        </div>

        <div className="relative z-10 text-sm text-blue-100/70">
          © {new Date().getFullYear()} Demand Planner Reporting.
          All rights reserved.
        </div>
      </div>

      {/* RIGHT SIDE - LOGIN FORM */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-10">

        <div className="w-full max-w-md">

          {/* Mobile Branding */}
          <div className="lg:hidden text-center mb-10">
            <div className="inline-flex items-center justify-center bg-[#4A628A] text-white p-4 rounded-2xl mb-4">
              <Warehouse size={32} />
            </div>

            <h1 className="text-xl font-bold text-[#4A628A]">
              DEMAND PLANNER REPORTING
            </h1>

            <p className="text-sm text-gray-500 mt-2">
              Warehouse & Distribution - Dept.
            </p>
          </div>

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-800">
              Welcome Back!
            </h2>

            <p className="text-gray-500 mt-2">
              Silakan login untuk melanjutkan ke dashboard.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
              <AlertCircle size={20} className="shrink-0 mt-0.5" />

              <p className="text-sm">
                {error}
              </p>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-5">

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                Email Address
              </label>

              <div className="relative">
                <Mail
                  size={19}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  id="email"
                  type="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  disabled={loading}
                  className="w-full pl-12 pr-4 py-3.5 border border-gray-200 rounded-xl outline-none transition focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20 disabled:bg-gray-100"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                Password
              </label>

              <div className="relative">
                <Lock
                  size={19}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  disabled={loading}
                  className="w-full pl-12 pr-12 py-3.5 border border-gray-200 rounded-xl outline-none transition focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20 disabled:bg-gray-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#4A628A] transition"
                  aria-label={
                    showPassword
                      ? "Sembunyikan password"
                      : "Tampilkan password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={20} />
                  ) : (
                    <Eye size={20} />
                  )}
                </button>
              </div>
            </div>

            {/* Login Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-[#4A628A] hover:bg-[#394F73] text-white font-semibold py-3.5 rounded-xl transition duration-200 shadow-md shadow-[#4A628A]/20 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Sedang Login...
                </>
              ) : (
                "Login"
              )}
            </button>

          </form>

          {/* Additional Links */}
          <div className="mt-7 space-y-4 text-center text-sm">

            <p className="text-gray-500">
              Lupa Password?{" "}
              <Link
                to="/forgot-password"
                className="font-semibold text-[#4A628A] hover:text-[#394F73] hover:underline"
              >
                Reset Password
              </Link>
            </p>

            <p className="text-gray-500">
              Belum punya akun?{" "}
              <Link
                to="/register"
                className="font-semibold text-[#4A628A] hover:text-[#394F73] hover:underline"
              >
                Daftar Akun
              </Link>
            </p>

          </div>

          {/* Footer */}
          <div className="mt-12 text-center text-xs text-gray-400">
            Secure Authentication powered by Supabase
          </div>

        </div>
      </div>
    </div>
  );
}
