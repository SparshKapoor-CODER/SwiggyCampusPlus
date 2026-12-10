import { Navigate } from 'react-router-dom';
import { useAuth, HOME } from '../lib/auth.jsx';

// UI convenience only. The server enforces access on every API call.
export default function RequireRole({ role, children }) {
  const { session } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== role) return <Navigate to={HOME[session.role]} replace />;
  return children;
}
