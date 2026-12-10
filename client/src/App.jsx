import { Routes, Route, Navigate } from 'react-router-dom';
import TopBar from './components/TopBar.jsx';
import RequireRole from './components/RequireRole.jsx';
import { useAuth, HOME } from './lib/auth.jsx';
import Login from './pages/Login.jsx';
import Pos from './pages/Pos.jsx';
import Student from './pages/Student.jsx';
import Merchant from './pages/Merchant.jsx';

export default function App() {
  const { session } = useAuth();
  return (
    <>
      <TopBar />
      <Routes>
        <Route path="/" element={<Navigate to={session ? HOME[session.role] : '/login'} replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/pos" element={<RequireRole role="cashier"><Pos /></RequireRole>} />
        <Route path="/student" element={<RequireRole role="student"><Student /></RequireRole>} />
        <Route path="/merchant" element={<RequireRole role="merchant"><Merchant /></RequireRole>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
