import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff } from 'lucide-react';
import { AuthFrame } from './AuthFrame';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../app/providers/auth-context';
import { passwordLogin, requestPasswordReset } from '../../services/auth';
import EmailVerification from './EmailVerification';
import { SetPassword } from './SetPassword';
import { safeNext } from '../../utils/safeNext';

export default function Login() { return <AuthFrame><LoginContent /></AuthFrame>; }

function LoginContent() {
  const [params] = useSearchParams();
  const mode = params.get('mode');
  const requestedNext = safeNext(params.get('next'));
  const next = requestedNext === '/dashboard' || requestedNext === '/dashboard/' ? '/home' : requestedNext;
  const { user, profile, loading, profileError, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [retryingProfile, setRetryingProfile] = useState(false);
  const setup = mode === 'setup' || mode === 'signup';
  const recovery = mode === 'recovery';
  const forgot = mode === 'forgot';

  useEffect(() => {
    if (loading || profileError || !user || setup || recovery || forgot) return;
    navigate(profile ? next : `/register?next=${encodeURIComponent(next)}`, { replace: true });
  }, [loading, profileError, user, setup, recovery, forgot, profile, next, navigate]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      document.getElementById('login-email')?.focus();
      return;
    }
    if (!forgot && !password) {
      setError('Enter your password.');
      document.getElementById('login-password')?.focus();
      return;
    }
    setBusy(true);
    try {
      if (forgot) { await requestPasswordReset(email); setSent(true); }
      else { await passwordLogin(email, password); setPassword(''); toast.success('Logged in.'); }
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };

  if (setup) return <EmailVerification />;
  if (loading) return <p role="status" className="p-8">Checking your session…</p>;
  if (recovery && user) return <SetPassword next={next} />;
  if (recovery) return <div className="p-8"><p>Open the latest recovery link from your email.</p><Link to="/login?mode=forgot">Request a new link</Link></div>;

  if (user && profileError && !forgot) return (
    <div className="auth-panel">
      <Card as="section" className="auth-login-form">

        <h1 className="text-2xl font-extrabold">Could not load your profile</h1>
        <p className="text-sm text-gray-600">You are logged in. Retry loading your profile to continue; you do not need to enter your password again.</p>
        <p role="alert" className="text-sm text-red-700">{profileError}</p>
        <Button type="button" isLoading={retryingProfile} onClick={async () => {
          setRetryingProfile(true);
          try { await refreshProfile(); }
          catch (failure) { toast.error(failure.message); }
          finally { setRetryingProfile(false); }
        }} className="auth-submit">
          {retryingProfile ? 'Loading profile…' : 'Retry profile'}
        </Button>
      </Card>
    </div>
  );

  return (
    <div>
      <form onSubmit={submit} noValidate className="auth-panel auth-login-form">

        <h1 className="text-2xl font-extrabold">{forgot ? 'Reset your password' : 'Sign In'}</h1>
        <span className="auth-urdu" lang="ur" dir="rtl" aria-hidden="true">{forgot ? 'پاس ورڈ بحال کریں' : 'اپنے اکاؤنٹ میں سائن ان کریں'}</span>
        <label htmlFor="login-email" className="block text-sm font-bold">Email address
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-gray-200 p-3 font-normal" />
        </label>
        {!forgot && <div className="auth-password">
          <div className="auth-label-row"><label htmlFor="login-password">Password</label>
            <Link to={`/login?mode=forgot&next=${encodeURIComponent(next)}`}>Forgot Password?</Link></div>
          <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>}
        {(error || profileError) && <p role="alert" className="text-sm text-red-700">{error || profileError}</p>}
        {sent && <p role="status" className="text-sm text-green-800">If the account exists, a recovery email has been sent. Check your inbox and spam.</p>}
        <Button type="submit" isLoading={busy} className="auth-submit">
          {busy ? 'Please wait…' : forgot ? 'Send recovery email' : 'Sign In'}
        </Button>
        <div className="auth-links">
          {forgot && <Link to={`/login?next=${encodeURIComponent(next)}`} onClick={() => { setError(''); setSent(false); }}>Back to Sign In</Link>}
          <Link to={`/login?mode=signup&next=${encodeURIComponent(next)}`}>Create Account</Link>
        </div>
      </form>
    </div>
  );
}
