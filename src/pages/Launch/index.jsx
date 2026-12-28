import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { isMockDataMode } from '../../lib/dataSource';
import { Loader } from '../../components/common/Loader';
import LogoImage from '../../assets/BloodConnectLogo.png';
import './launch.css';

let splashShown = false;

export default function Launch() {
  const { session, loading } = useAuth();
  const [ready, setReady] = useState(splashShown);
  const [loadedAt] = useState(() => Date.now());
  const authenticated = Boolean(session?.user && (isMockDataMode || (session.expires_at ?? 0) * 1000 > loadedAt));

  useEffect(() => {
    if (!authenticated || splashShown) return undefined;
    const timer = window.setTimeout(() => {
      splashShown = true;
      setReady(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [authenticated]);

  if (loading) return <div className="launch launch-loading"><Loader variant="form" label="Loading BloodConnect" /></div>;
  if (authenticated && ready) return <Navigate to="/home" replace />;

  return (
    <div className="launch" lang="en" dir="ltr">
      <header className="launch-header">
        <div className="launch-brand"><span className="launch-brand-icon"><img src={LogoImage} alt="" /></span> BloodConnect</div>
      </header>
      <div className="launch-center">
        <div className="launch-mark"><img src={LogoImage} alt="BloodConnect logo" /></div>
        <h1 lang="ur" dir="rtl">ایک قطرہ، ایک نئی زندگی</h1>
        <p>One drop. A new life.</p>
      </div>
      <footer className="launch-footer">
        {authenticated ? <div className="launch-progress" role="status" aria-label="Opening Home"><span /></div> : (
          <div className="launch-actions">
            <Link className="launch-login" to="/login">Log In</Link>
            <Link className="launch-signup" to="/login?mode=signup">Sign Up</Link>
          </div>
        )}
        <small>Community Blood Donation Network</small>
      </footer>
    </div>
  );
}
