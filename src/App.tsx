import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        
        {/* Rute sementara untuk menu lain agar tidak error saat diklik */}
        <Route path="/monitoring-stok" element={<Dashboard />} />
        <Route path="/pemerataan-stok" element={<Dashboard />} />
        <Route path="/forecast-deviasi" element={<Dashboard />} />
        <Route path="/unggah-data" element={<Dashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;