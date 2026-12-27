import { Outlet } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../../components/navigation/Navbar';
import { MockModeBanner } from '../../components/common/MockModeBanner';

export function MainLayout() {
  const launch = useLocation().pathname === '/';
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {!launch && <MockModeBanner />}
      {!launch && <Navbar />}
      <main className="flex-1 w-full">
        <Outlet />
      </main>
     
    </div>
  );
}
