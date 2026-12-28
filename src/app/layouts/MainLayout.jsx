import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';
import { CommunityHeader } from '../../components/navigation/CommunityHeader';
import { useAuth } from '../providers/auth-context';

export function MainLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const communityHome = pathname.replace(/\/$/, '') === '/home' && Boolean(user);
  const launch = pathname === '/';
  const standalone = ['/request', '/register', '/admin', '/profile', '/login', '/privacy', '/terms', '/unsubscribe'].includes(pathname);
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {!launch && <MockModeBanner />}
      {communityHome ? <CommunityHeader /> : !launch && !standalone && <Navbar />}
      <main className="flex-1 w-full">
        <Outlet />
      </main>
    </div>
  );
}
