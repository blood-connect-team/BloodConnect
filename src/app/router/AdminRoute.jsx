import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../providers/auth-context';
import { Loader } from '../../components/common/Loader';

export function AdminRoute() {
  const { loading, isAdmin } = useAuth();
  if (loading) return <Loader />;
  return isAdmin ? <Outlet /> : <Navigate to="/dashboard" replace />;
}
