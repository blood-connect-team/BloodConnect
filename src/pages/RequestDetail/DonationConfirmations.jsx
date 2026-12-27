import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { confirmDonation, getMyRequestDonationStatus } from '../../services/requests';
import { Button } from '../../components/common/Button';

/** Owner-only donation confirmations. Acceptance is never treated as a donation. */
export function DonationConfirmations({ requestId, unitsNeeded, onChanged }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let live = true;
    getMyRequestDonationStatus(requestId)
      .then((data) => { if (live) { setRows(data); setError(null); } })
      .catch((e) => { if (live) { setRows([]); setError(e.message); } });
    return () => { live = false; };
  }, [requestId, retry]);

  const confirm = async (responseId, outcome) => {
    const message = outcome === 'donated'
      ? 'Mark this donor as Donated? Only confirm after the donation actually happened.'
      : 'Mark this donor as Did not come? This cannot be changed later.';
    if (!window.confirm(message)) return;
    setBusyId(responseId);
    try {
      await confirmDonation(responseId, outcome);
      toast.success(`Saved: ${outcome === 'donated' ? 'Donated' : 'Did not come'}.`);
      onChanged?.();
      setRetry((value) => value + 1);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const donated = (rows ?? []).filter((row) => row.outcome === 'donated').length;
  const considerFulfilment = rows !== null && donated >= unitsNeeded;

  return (
    <div className="mt-6 rounded-2xl border border-gray-200 p-4">
      <h2 className="text-sm font-extrabold text-gray-900">Confirm donations</h2>
      <p className="mt-1 text-xs text-gray-600">Only you, the request owner, can record whether an accepted donor donated. This does not check medical eligibility or mark the request fulfilled.</p>
      {error ? (
        <p role="alert" className="mt-3 text-xs text-red-600">{error} <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-bold underline">Retry</button></p>
      ) : rows === null ? (
        <p role="status" className="mt-3 text-xs text-gray-500">Loading confirmations…</p>
      ) : rows.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500">No accepted donors to confirm yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li key={row.response_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2">
              <span className="text-sm font-semibold text-gray-800">
                {row.full_name}
                {row.outcome && <span className="ml-2 font-normal text-gray-600">· {row.outcome === 'donated' ? 'Donated' : 'Did not come'}</span>}
              </span>
              {!row.outcome && (
                <span className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={busyId === row.response_id} onClick={() => confirm(row.response_id, 'donated')}>Donated</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busyId === row.response_id} onClick={() => confirm(row.response_id, 'did_not_come')}>Did not come</Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {considerFulfilment && (
        <div role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {donated} of {unitsNeeded} unit{unitsNeeded === 1 ? '' : 's'} confirmed as donated. Check with the hospital and consider marking this request fulfilled using the button below.
        </div>
      )}
    </div>
  );
}
