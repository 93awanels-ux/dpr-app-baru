// src/App.tsx
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';

import Login from './pages/Login';
import Register from './pages/Register';
import UpdatePassword from './pages/UpdatePassword';
import ForgotPassword from './pages/ForgotPassword';

// Halaman setelah login dimuat saat dibuka (code splitting) supaya bundel awal kecil
const Dashboard = lazy(() => import('./pages/Dashboard'));
const MonitoringStok = lazy(() => import('./pages/MonitoringStok'));
const PemerataanStok = lazy(() => import('./pages/PemerataanStok'));
const ForecastDeviasi = lazy(() => import('./pages/ForecastDeviasi'));
const UnggahData = lazy(() => import('./pages/UnggahData'));

function Home() {
  const { session, authLoading } = useApp();
  if (authLoading) return null;
  return <Navigate to={session ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />

            {/* Publik */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/update-password" element={<UpdatePassword />} />

            {/* Wajib login — memakai MainLayout */}
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/monitoring-stok" element={<MonitoringStok />} />
                <Route path="/pemerataan-stok" element={<PemerataanStok />} />
                <Route path="/forecast-deviasi" element={<ForecastDeviasi />} />
                {/* Khusus admin */}
                <Route element={<ProtectedRoute adminOnly />}>
                  <Route path="/unggah-data" element={<UnggahData />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}
