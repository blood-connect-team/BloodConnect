import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../common/Logo';
import { useAuth } from '../../app/providers/auth-context';
import { InboxLink } from './InboxLink';
import { LogoutButton } from './LogoutButton';

const linkClass = 'text-gray-600 hover:text-brand-red px-3 py-2 text-sm font-medium transition-colors';
const pillClass = 'rounded-full border border-brand-red px-4 py-2 text-sm font-semibold text-brand-red transition-colors hover:bg-brand-red hover:text-white';

export function Navbar() {
  const { user, donor, isAdmin } = useAuth();
  const location = useLocation();

  const links = (
    <>
      <Link to="/request" className={linkClass}>Need Blood</Link>
      {user ? (
        <>
          {!donor && <Link to="/register" className={linkClass}>Become a Donor</Link>}
          <Link to="/dashboard/requests" className={linkClass}>My Activity</Link>
          {isAdmin && <Link to="/admin" className={linkClass}>Admin</Link>}
          <InboxLink key={user.id} userId={user.id} />
          <Link to="/profile" className={linkClass}>My Profile</Link>

          <LogoutButton className={pillClass} />
        </>
      ) : (
        <Link to="/login" className={pillClass}>Log in / Sign up</Link>
      )}
    </>
  );

  return (
    <nav aria-label="Main navigation" className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/80 backdrop-blur-md">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link to={location.pathname === '/home' ? '/home' : '/'} className="flex items-center gap-2 transition-opacity hover:opacity-80">
            <Logo variant="compact" />
          </Link>

          <div className="hidden lg:flex items-center space-x-4">{links}</div>

          <div className="lg:hidden">
            {user ? <InboxLink userId={user.id} iconOnly /> : <Link to="/login" className={pillClass}>Log in</Link>}
          </div>
        </div>
      </div>
    </nav>
  );
}
