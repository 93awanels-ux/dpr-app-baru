import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { LockKeyhole, Loader2, CheckCircle2 } from "lucide-react";

export default function UpdatePassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Password dan Konfirmasi Password tidak cocok.");
      return;
    }
    
    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
      setTimeout(() => navigate("/login"), 3000); // Arahkan ke login setelah 3 detik
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-6">
      <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-xl border border-slate-100 w-full max-w-md">
        
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-50 text-[#4A628A] rounded-full flex items-center justify-center mx-auto mb-4">
            <LockKeyhole size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-800">Buat Password Baru</h2>
          <p className="text-slate-500 text-sm mt-2">Silakan masukkan password baru Anda.</p>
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
              Password berhasil diubah!
            </div>
            <p className="text-slate-500 text-sm">Anda akan diarahkan ke halaman Login...</p>
          </div>
        ) : (
          <form onSubmit={handleUpdate} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Password Baru</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-12 px-4 rounded-lg border border-slate-200 outline-none focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20"
                placeholder="Masukkan password baru"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Konfirmasi Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full h-12 px-4 rounded-lg border border-slate-200 outline-none focus:border-[#4A628A] focus:ring-2 focus:ring-[#4A628A]/20"
                placeholder="Ulangi password baru"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 flex items-center justify-center gap-2 rounded-lg bg-[#4A628A] text-white font-semibold hover:bg-[#394F73] disabled:opacity-60"
            >
              {loading ? <Loader2 size={20} className="animate-spin" /> : "Simpan Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}