import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { Card } from '../../components/common/Card';
import { getMyDonorHistory } from '../../services/requests';

export default function DonorHistory() {
  const { user } = useAuth();
  const load = useCallback(() => getMyDonorHistory(), []);
  const { data, error, refresh } = useAsyncResource(user.id, load);

  return (
    <Card as="section" className="mx-auto max-w-3xl rounded-3xl border-gray-100 p-5 sm:p-8">
      <Link to="/dashboard" className="text-sm font-bold text-red-700 underline">Back to dashboard</Link>
      <h1 className="mt-5 text-2xl font-extrabold text-gray-900">My response history</h1>
      <p className="mt-2 text-sm text-gray-600">Your past responses are shown here. A response does not confirm a donation.</p>
      {error ? <div role="alert" className="mt-5 text-red-700">{error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button></div>
        : data === null ? <p role="status" className="mt-5 text-sm text-gray-600">Loading history…</p>
          : data.length === 0 ? <p className="mt-5 text-sm text-gray-600">You have no response history yet.</p>
            : <ul className="mt-5 space-y-3">{data.map((row) => (
              <li key={row.response_id} className="rounded-2xl border border-gray-200 p-4">
                <h2 className="font-bold text-gray-900">{row.hospital_name || 'Request removed'}</h2>
                <p className="mt-1 text-sm text-gray-600">{row.city || 'City unavailable'} · {row.blood_group || 'Group unavailable'}</p>
                <p className="mt-1 text-sm text-gray-600">{new Date(row.responded_at).toLocaleDateString()} · Response: {row.response_status} · Request: {row.request_status}</p>
              </li>
            ))}</ul>}
    </Card>
  );
}
