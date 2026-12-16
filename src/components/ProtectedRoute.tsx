// src/components/ProtectedRoute.tsx
import { Navigate, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function ProtectedRoute({ adminOnly = false }: { adminOnly?: boolean }) {
  const { session, profile, authLoading, signOut, tr } = useApp();

  if (authLoading) {
    return (
      <div className="dpr-boot" role="status">
        <div className="box"><div className="spin" /><div>{tr('Memuat…')}</div></div>
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace />;

  if (profile && !profile.active) {
    return (
      <div className="dpr-boot">
        <div className="box">
          <p>{tr('Akun Anda belum aktif atau telah dinonaktifkan. Hubungi admin.')}</p>
          <button onClick={() => void signOut()}>Logout</button>
        </div>
      </div>
    );
  }
  if (adminOnly && profile?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
