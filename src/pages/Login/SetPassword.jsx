import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { setVerifiedPassword } from '../../services/auth';
import { useAuth } from '../../app/providers/auth-context';

export function SetPassword({ next = '/dashboard' }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (event) => {
    event.preventDefault();
    if (password.length < 8 || confirm !== password) {
      setError(password.length < 8 ? 'Use at least 8 characters.' : 'Passwords do not match.');
      document.getElementById(password.length < 8 ? 'new-password' : 'confirm-password')?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await setVerifiedPassword(password);
      setPassword('');
      setConfirm('');
      toast.success('Password saved. Use your email and password next time.');
      navigate(profile ? next : `/register?next=${encodeURIComponent(next)}`, { replace: true });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate className="mx-auto my-12 max-w-md space-y-5 rounded-3xl border border-gray-100 bg-white p-8">
      <h1 className="text-2xl font-bold">Set your password</h1>
      <p className="text-sm text-gray-600">Your email is verified. Choose a password to log in next time.</p>
      <label htmlFor="new-password" className="block text-sm font-bold">New password
        <input id="new-password" type="password" autoComplete="new-password" value={password}
          onChange={(event) => setPassword(event.target.value)} className="mt-2 block w-full rounded-xl border p-3" />
      </label>
      <label htmlFor="confirm-password" className="block text-sm font-bold">Confirm password
        <input id="confirm-password" type="password" autoComplete="new-password" value={confirm}
          onChange={(event) => setConfirm(event.target.value)} className="mt-2 block w-full rounded-xl border p-3" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-red-600 p-3 font-bold text-white disabled:opacity-50">
        {busy ? 'Saving…' : 'Save password'}
      </button>
    </form>
  );
}
