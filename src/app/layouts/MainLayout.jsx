import { Outlet } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';

export function MainLayout() {
  const { pathname } = useLocation();
  const launch = pathname === '/';
  const request = pathname === '/request';
  const register = pathname === '/register';
  const admin = pathname === '/admin';
  const legal = ['/privacy', '/terms', '/unsubscribe'].includes(pathname);
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {!launch && <MockModeBanner />}
      {!launch && !request && !register && !admin && !legal && <Navbar />}
      <main className="flex-1 w-full">
        <Outlet />
      </main>
     
    </div>
  );
}
