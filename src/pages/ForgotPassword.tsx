import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Mail, Loader2, CheckCircle2, ArrowLeft } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/update-password`,
      });
      if (error) throw error;
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim email reset.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-6">
      <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-xl border border-slate-100 w-full max-w-md">
        
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-50 text-[#4A628A] rounded-full flex items-center justify-center mx-auto mb-4">
            <Mail size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-800">Lupa Password?</h2>
          <p className="text-slate-500 text-sm mt-2">
            Masukkan email Anda. Kami akan mengirimkan tautan untuk mereset password.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {success ? (
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 text-green-600 font-semibold mb-4">
              <CheckCircle2 size={24} />
              Email terkirim!
            </div>
            <p className="text-slate-500 text-sm mb-6">
              Silakan cek kotak masuk email Anda dan klik tautan reset password.
            </p>
            <Link to="/login" className="inline-flex items-center gap-2 text-[#4A628A] font-semibold hover:underline">
              <ArrowLeft size={18} /> Kembali ke Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full h-12 px-4 rounded-lg border border-slate-200 outline-none focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20"
                placeholder="nama@email.com"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 flex items-center justify-center gap-2 rounded-lg bg-[#4A628A] text-white font-semibold hover:bg-[#394F73] disabled:opacity-60"
            >
              {loading ? <Loader2 size={20} className="animate-spin" /> : "Kirim Tautan Reset"}
            </button>
          </form>
        )}

        {!success && (
          <div className="mt-6 text-center">
            <Link to="/login" className="text-sm text-slate-500 hover:text-[#4A628A]">
              Ingat password Anda? Kembali ke Login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}