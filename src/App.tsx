import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import UpdatePassword from './pages/UpdatePassword';
import ForgotPassword from './pages/ForgotPassword';
import Dashboard from './pages/Dashboard';
import MonitoringStok from './pages/MonitoringStok';
import PemerataanStok from './pages/PemerataanStok';
import ForecastDeviasi from './pages/ForecastDeviasi';
import UnggahData from './pages/UnggahData';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/dashboard" element={<Dashboard />} />
        
        {/* Rute sementara untuk menu lain agar tidak error saat diklik */}
        <Route path="/monitoring-stok" element={<MonitoringStok />} />
        <Route path="/pemerataan-stok" element={<PemerataanStok />} />
        <Route path="/forecast-deviasi" element={<ForecastDeviasi />} />
        <Route path="/unggah-data" element={<UnggahData />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;