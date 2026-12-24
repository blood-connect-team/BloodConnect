import { useCallback } from 'react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMyDonationConfirmations } from '../../services/requests';
import { Card } from '../../components/common/Card';

/** Factual, non-identifying confirmation status recorded by the request owner (#55). */
export function DonationStatus({ userId }) {
  const load = useCallback(() => getMyDonationConfirmations(), []);
  const { data, error, refresh } = useAsyncResource(`${userId}/confirmations`, load, 15000);

  return (
    <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-gray-900">Your confirmed donation status</h2>
        <button type="button" onClick={refresh} className="text-sm font-bold text-gray-700 underline">Refresh status</button>
      </div>
      <p className="text-xs text-gray-500">Recorded by the requester after an accepted response. An acceptance alone is never a donation.</p>
      {error ? (
        <div role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button></div>
      ) : data === null ? (
        <p role="status" className="mt-3 text-sm text-gray-600">Loading confirmation status…</p>
      ) : data.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">No donation confirmations have been recorded yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {data.map((row) => (
            <li key={row.response_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2 text-sm">
              <span className="font-bold text-gray-900">{row.outcome === 'donated' ? 'Donated' : 'Did not come'}</span>
              <span className="text-xs text-gray-500">{new Date(row.confirmed_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
