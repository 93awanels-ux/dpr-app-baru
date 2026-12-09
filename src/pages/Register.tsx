import { Link } from "react-router-dom";
import { UserPlus } from "lucide-react";

export default function Register() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-6">
      <div className="bg-white p-8 sm:p-12 rounded-2xl shadow-xl border border-slate-100 max-w-md w-full text-center">
        
        <div className="w-16 h-16 bg-blue-50 text-[#4A628A] rounded-full flex items-center justify-center mx-auto mb-6">
          <UserPlus size={32} />
        </div>

        <h2 className="text-2xl font-bold text-slate-800 mb-3">
          Pendaftaran Akun Ditutup
        </h2>
        
        <p className="text-slate-500 mb-8 leading-relaxed">
          Untuk menjaga keamanan data perusahaan, pembuatan akun baru hanya dapat dilakukan oleh Administrator. 
          Silakan hubungi tim IT atau Admin Demand Planner untuk mendapatkan akses.
        </p>

        <Link 
          to="/login" 
          className="inline-block w-full py-3.5 bg-[#4A628A] text-white font-semibold rounded-xl hover:bg-[#394F73] transition-colors"
        >
          Kembali ke Halaman Login
        </Link>

      </div>
    </div>
  );
}