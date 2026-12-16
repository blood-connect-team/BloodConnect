import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { getMyRequests } from '../../services/requests';

export default function MyRequests({ embedded = false }) {
  const { user } = useAuth();
  const [state, setState] = useState({ key: null, rows: null, error: null });
  const [retry, setRetry] = useState(0);
  const current = state.key === user.id;
  const rows = current ? state.rows : null;
  const error = current ? state.error : null;
  const Heading = embedded ? 'h2' : 'h1';

  useEffect(() => {
    let active = true;
    getMyRequests(user.id)
      .then((data) => active && setState({ key: user.id, rows: data, error: null }))
      .catch((e) => active && setState({ key: user.id, rows: null, error: e.message }));
    return () => { active = false; };
  }, [user.id, retry]);

  const refresh = () => {
    setState({ key: null, rows: null, error: null });
    setRetry((value) => value + 1);
  };

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Heading className="text-xl font-extrabold text-gray-900">My requests</Heading>
        <div className="flex flex-wrap gap-3 text-sm font-bold">
          <Link to="/request" className="text-red-700 underline">New request</Link>
          <button type="button" onClick={refresh} disabled={!rows && !error} className="text-gray-700 underline disabled:text-gray-400">Refresh requests</button>
        </div>
      </div>
      {error ? (
        <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button></div>
      ) : rows === null ? (
        <p role="status" className="py-6 text-sm text-gray-600">Loading your requests…</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-sm text-gray-600">You have not created any requests. You can request blood without becoming a donor.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((request) => (
            <li key={request.id} className="rounded-2xl border border-gray-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-gray-900">{request.hospital_name}</h3>
                  <p className="mt-1 text-sm text-gray-600">{request.blood_group} · {request.units_needed} unit{request.units_needed === 1 ? '' : 's'} · {request.cities?.name || 'City unavailable'}</p>
                  <p className="mt-1 text-sm capitalize text-gray-600">{request.status} · {request.urgency}</p>
                </div>
                <Link to={`/dashboard/requests/${request.id}`} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50">View request</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
