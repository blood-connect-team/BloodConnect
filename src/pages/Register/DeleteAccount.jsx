import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { deleteMyAccount } from '../../services/auth';

export function DeleteAccount() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (confirmation !== 'DELETE') {
      setError('Type DELETE to confirm.');
      document.getElementById('delete-confirmation')?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount();
      toast.success('Your account was deleted.');
      navigate('/', { replace: true });
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="mt-8 rounded-2xl border border-red-200 bg-white p-5">
    <h2 className="text-lg font-bold text-gray-900">Delete account</h2>
    <p className="mt-2 text-sm text-gray-600">This permanently removes your account and personal details. Your active requests will close and your donor acceptances will be withdrawn. People who already saved your number may still have it.</p>
    {!open ? <button type="button" className="mt-4 text-sm font-bold text-red-700 underline" onClick={() => setOpen(true)}>Delete my account</button>
      : <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
        <label htmlFor="delete-confirmation" className="block text-sm font-bold">Type DELETE to confirm</label>
        <input id="delete-confirmation" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setError(''); }}
          autoComplete="off" className="w-full rounded-xl border border-gray-300 p-3" aria-invalid={Boolean(error)} aria-describedby={error ? 'delete-error' : undefined} />
        {error && <p id="delete-error" role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-4">
          <button type="submit" disabled={busy} className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Deleting…' : 'Permanently delete account'}</button>
          <button type="button" disabled={busy} onClick={() => { setOpen(false); setConfirmation(''); setError(''); }} className="text-sm font-bold text-gray-700 underline">Cancel</button>
        </div>
      </form>}
  </section>;
}
