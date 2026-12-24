import { useState } from 'react';
import toast from 'react-hot-toast';
import { extendRequest } from '../../services/requests';

export function ExtendRequest({ requestId, onExtended }) {
  const [hours, setHours] = useState('24');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (busy || !window.confirm(`Extend this request by ${hours} hours? You can only extend once.`)) return;
    setBusy(true);
    try {
      await extendRequest(requestId, Number(hours));
      toast.success('Request extended.');
      onExtended();
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 p-4">
      <div>
        <label htmlFor="extension-hours" className="block text-sm font-bold text-gray-800">Extend once by</label>
        <select id="extension-hours" value={hours} onChange={(event) => setHours(event.target.value)} className="mt-1 rounded-lg border border-gray-300 p-2 text-sm">
          {Array.from({ length: 24 }, (_, index) => index + 1).map((hour) => <option key={hour} value={hour}>{hour} hour{hour === 1 ? '' : 's'}</option>)}
        </select>
      </div>
      <button type="submit" disabled={busy} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 disabled:opacity-50">Extend request</button>
    </form>
  );
}
