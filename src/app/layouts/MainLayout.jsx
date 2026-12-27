import { Outlet } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';

export function MainLayout() {
  const { pathname } = useLocation();
  const launch = pathname === '/';
  const request = pathname === '/request';
  const register = pathname === '/register' || pathname === '/login';
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {!launch && <MockModeBanner />}
      {!launch && !request && !register && <Navbar />}
      <main className="flex-1 w-full">
        <Outlet />
      </main>
     
    </div>
  );
}
