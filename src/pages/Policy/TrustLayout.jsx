import { Link } from 'react-router-dom';
import { Gavel, Home, MailCheck, Shield, UserRound } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import './policy.css';

const links = [
  { id: 'privacy', to: '/privacy', label: 'Privacy Policy', short: 'Privacy', icon: Shield },
  { id: 'terms', to: '/terms', label: 'Terms of Use', short: 'Terms', icon: Gavel },
  { id: 'email', to: '/privacy?section=email', label: 'Email Preferences', short: 'Email Alerts', icon: MailCheck },
];

export function TrustLayout({ active, children }) {
  return <div className="trust-screen">
    <header className="trust-header"><div className="trust-header-inner">
      <Link to="/home" className="trust-brand"><Logo variant="compact" /></Link>
      <div className="trust-header-links"><Link to="/home"><Home size={16} aria-hidden="true" /> Back to Home</Link>
        <Link to="/register"><UserRound size={16} aria-hidden="true" /> Profile</Link></div>
    </div></header>
    <div className="trust-layout">
      <aside className="trust-sidebar"><div className="trust-side-heading"><h2>Trust &amp; Legal</h2>
        <span className="trust-urdu" lang="ur" dir="rtl" aria-hidden="true">اعتماد اور قانونی معلومات</span></div>
        <nav aria-label="Trust and legal">{links.map(({ id, to, label, short, icon: Icon }) => <Link key={id} to={to}
          aria-current={active === id ? 'page' : undefined}><span className="trust-full">{label}</span>
          <span className="trust-short">{short}</span><Icon size={17} aria-hidden="true" /></Link>)}</nav>
      </aside>
      <div className="trust-main">{children}</div>
      <footer className="trust-footer"><Link to="/home">Back to Home</Link><span>·</span><Link to="/register">Profile &amp; Settings</Link></footer>
    </div>
  </div>;
}
