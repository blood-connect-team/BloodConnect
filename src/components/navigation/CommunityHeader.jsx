import { Link, useLocation } from 'react-router-dom';
import { History, Home, UserRound } from 'lucide-react';
import { useAuth } from '../../app/providers/auth-context';
import { Logo } from '../common/Logo';
import { InboxLink } from './InboxLink';
import './community-header.css';

const destinations = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/dashboard/requests', label: 'My Activity', icon: History },
  { to: '/profile', label: 'Profile', icon: UserRound },
];

export function CommunityHeader() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const current = pathname.replace(/\/$/, '');
  return <header className="community-header">
    <div className="community-header-inner">
      <Link to="/home" className="community-logo"><Logo variant="compact" /></Link>
      <nav className="community-nav" aria-label="Main navigation">
        {destinations.map(({ to, label, icon: Icon }) => <Link key={to} to={to} aria-current={current === to ? 'page' : undefined}>
          <Icon size={17} aria-hidden="true" />{label}
        </Link>)}
      </nav>
      {user ? <InboxLink key={user.id} userId={user.id} iconOnly /> : <Link to="/login" className="community-login">Log in</Link>}
    </div>
  </header>;
}
