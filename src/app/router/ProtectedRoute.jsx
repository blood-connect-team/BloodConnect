import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../providers/auth-context';
import { Loader } from '../../components/common/Loader';
import NotFound from '../../pages/NotFound';

/**
 * Lets the user through only with a real Supabase session (UX only: the database's
 * Row Level Security is what actually protects the data).
 * - not logged in      -> /login?next=<current path>
 * - requireProfile and no profile yet -> /register (complete your profile)
 */
export function ProtectedRoute({ requireProfile = true, requireAdmin = false }) {
  const { user, profile, loading, profileError, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <Loader />;

  const next = encodeURIComponent(location.pathname + location.search);
  if (!user) return <Navigate to={`/login?next=${next}`} replace />;
  if (profileError) return <div role="alert" className="p-6">Could not load your profile. <button type="button" onClick={() => window.location.reload()} className="underline">Retry</button></div>;
  if (requireProfile && !profile) return <Navigate to={`/register?next=${next}`} replace />;
  if (requireAdmin && !isAdmin) return <NotFound />;

  return <Outlet />;
}
