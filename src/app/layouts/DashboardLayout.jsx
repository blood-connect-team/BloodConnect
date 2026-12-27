import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';

export function DashboardLayout() {
  const { pathname } = useLocation();
  const tracking = /^\/dashboard\/requests\/[^/]+\/?$/.test(pathname);
  return (
    <div className={tracking ? 'tracking-layout' : 'min-h-screen flex flex-col bg-gray-50'}>
      <MockModeBanner />
      {!tracking && <Navbar />}
      <main className="flex-1 relative overflow-y-auto focus:outline-none">
        <div className={tracking ? '' : 'py-6'}>
          <div className={tracking ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 md:px-8'}>
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
