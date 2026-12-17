// src/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';

import Login from './pages/Login';
import Register from './pages/Register';
import UpdatePassword from './pages/UpdatePassword';
import ForgotPassword from './pages/ForgotPassword';

// Halaman yang sudah memakai kerangka baru (MainLayout)
import Dashboard from './pages/Dashboard';
import MonitoringStok from './pages/MonitoringStok';
import PemerataanStok from './pages/PemerataanStok';
import UnggahData from './pages/UnggahData';

// Halaman lama (masih membawa Sidebar/TopBar sendiri) — dipindah ke MainLayout satu per satu
import ForecastDeviasi from './pages/ForecastDeviasi';

function Home() {
  const { session, authLoading } = useApp();
  if (authLoading) return null;
  return <Navigate to={session ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />

          {/* Publik */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/update-password" element={<UpdatePassword />} />

          {/* Wajib login — halaman lama (belum memakai MainLayout) */}
          <Route element={<ProtectedRoute />}>
            <Route path="/forecast-deviasi" element={<ForecastDeviasi />} />
          </Route>

          {/* Wajib login — memakai MainLayout */}
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/monitoring-stok" element={<MonitoringStok />} />
              <Route path="/pemerataan-stok" element={<PemerataanStok />} />
              {/* Khusus admin */}
              <Route element={<ProtectedRoute adminOnly />}>
                <Route path="/unggah-data" element={<UnggahData />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
