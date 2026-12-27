import { Link } from 'react-router-dom';
import { HandHeart, ShieldCheck, HeartHandshake } from 'lucide-react';
import logo from '../../assets/BloodConnectLogo.png';
import './auth.css';

export function AuthFrame({ children }) {
  return <div className="auth-screen">
    <header className="auth-header"><Link to="/" className="auth-brand">
      <span><img src={logo} alt="" /></span> BloodConnect
    </Link></header>
    <div className="auth-layout">
      <aside className="auth-intro">
        <span className="auth-intro-icon"><HandHeart size={24} aria-hidden="true" /></span>
        <h2>Connect for urgent blood requests.</h2>
        <span className="auth-urdu" lang="ur" dir="rtl" aria-hidden="true">خون کی ضرورت میں ساتھ دیں</span>
        <p>Sign in or create an account to request blood for a hospital or respond as a voluntary donor.</p>
        <ul><li><ShieldCheck size={16} aria-hidden="true" /> Consent-first contact sharing</li>
          <li><HeartHandshake size={16} aria-hidden="true" /> Voluntary blood donation</li></ul>
      </aside>
      <div className="auth-form-area">{children}</div>
    </div>
  </div>;
}
