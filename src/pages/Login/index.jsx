import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Logo } from '../../components/common/Logo';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../app/providers/auth-context';
import { passwordLogin, requestPasswordReset } from '../../services/auth';
import EmailVerification from './EmailVerification';
import { SetPassword } from './SetPassword';
import { safeNext } from '../../utils/safeNext';

export default function Login() {
  const [params] = useSearchParams();
  const mode = params.get('mode');
  const requestedNext = safeNext(params.get('next'));
  const next = requestedNext === '/dashboard' || requestedNext === '/dashboard/' ? '/home' : requestedNext;
  const { user, profile, loading, profileError, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-[calc(100vh-4rem)] bg-red-50/40 px-4 py-10">
      <Card as="section" className="mx-auto max-w-md space-y-5 rounded-3xl border-gray-100 p-8">
        <Logo variant="compact" />
        <h1 className="text-2xl font-extrabold">Could not load your profile</h1>
        <p className="text-sm text-gray-600">You are logged in. Retry loading your profile to continue; you do not need to enter your password again.</p>
        <p role="alert" className="text-sm text-red-700">{profileError}</p>
        <Button type="button" isLoading={retryingProfile} onClick={async () => {
          setRetryingProfile(true);
          try { await refreshProfile(); }
          catch (failure) { toast.error(failure.message); }
          finally { setRetryingProfile(false); }
        }} className="h-12 w-full rounded-xl font-bold">
          {retryingProfile ? 'Loading profile…' : 'Retry profile'}
        </Button>
      </Card>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-red-50/40 px-4 py-10">
      <Card as="form" onSubmit={submit} noValidate className="mx-auto max-w-md space-y-5 rounded-3xl border-gray-100 p-8">
        <Logo variant="compact" />
        <h1 className="text-2xl font-extrabold">{forgot ? 'Reset your password' : 'Log in'}</h1>
        <p className="text-sm text-gray-600">{forgot ? 'We will send a recovery link to your email.' : 'Use your email and password. New here? Verify your email once to get started.'}</p>
        <label htmlFor="login-email" className="block text-sm font-bold">Email address
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-gray-200 p-3 font-normal" />
        </label>
        {!forgot && <label htmlFor="login-password" className="block text-sm font-bold">Password
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-gray-200 p-3 font-normal" />
        </label>}
        {(error || profileError) && <p role="alert" className="text-sm text-red-700">{error || profileError}</p>}
        {sent && <p role="status" className="text-sm text-green-800">If the account exists, a recovery email has been sent. Check your inbox and spam.</p>}
        <Button type="submit" isLoading={busy} className="h-12 w-full rounded-xl font-bold">
          {busy ? 'Please wait…' : forgot ? 'Send recovery email' : 'Log in'}
        </Button>
        <div className="flex flex-wrap justify-between gap-3 text-sm text-red-700">
          <Link to={forgot ? '/login' : '/login?mode=forgot'} onClick={() => { setError(''); setSent(false); }}>{forgot ? 'Back to login' : 'Forgot password?'}</Link>
          <Link to={`/login?mode=signup&next=${encodeURIComponent(next)}`}>Create account / set first password</Link>
        </div>
      </Card>
    </div>
  );
}
