import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';

export function DashboardLayout() {
  const { pathname } = useLocation();
  const activity = pathname.replace(/\/$/, '') === '/dashboard/requests';
  const details = pathname.startsWith('/dashboard/requests/') && pathname.replace(/\/$/, '').endsWith('/details');
  const incoming = pathname.startsWith('/dashboard/incoming/');
  const tracking = /^\/dashboard\/requests\/[^/]+\/?$/.test(pathname);
  const immersive = activity || details || incoming || tracking;
  return (
    <div className={tracking ? 'tracking-layout' : 'min-h-screen flex flex-col bg-gray-50'}>
      <MockModeBanner />
      {!immersive && <Navbar />}
      <main className="flex-1 relative overflow-y-auto focus:outline-none">
        {immersive ? <Outlet /> : <div className="py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
            <Outlet />
          </div>
        </div>}
      </main>
    </div>
  );
}
