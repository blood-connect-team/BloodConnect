import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMyRequests, MY_REQUESTS_PAGE_SIZE } from '../../services/requests';
import { Card } from '../../components/common/Card';
import { formatBloodComponent } from '../../services/request-options';
import { UrgencyBadge } from '../../components/common/UrgencyBadge';
import { MyActivity } from './MyActivity';

export default function MyRequests({ embedded = false }) {
  const { user, donor } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const fetchRequests = useCallback(() => getMyRequests(user.id), [user.id]);
  const { data: rows, error, refresh } = useAsyncResource(user.id, fetchRequests);
  const [pages, setPages] = useState({ base: null, rows: [], error: '', loading: false });
  const inFlight = useRef(false);
  const current = pages.base === rows ? pages : { rows: [], error: '', loading: false };
  const lastPage = current.rows.at(-1) ?? rows;
  const hasMore = lastPage?.length === MY_REQUESTS_PAGE_SIZE;
  const allRows = rows && [...new Map([...rows, ...current.rows.flat()].map((row) => [row.id, row])).values()];
  const loadMore = async () => {
    if (!lastPage?.length || inFlight.current) return;
    inFlight.current = true;
    const cursor = lastPage.at(-1);
    setPages({ base: rows, rows: current.rows, error: '', loading: true });
    try {
      const next = await getMyRequests(user.id, cursor);
      setPages({ base: rows, rows: [...current.rows, next], error: '', loading: false });
    } catch (failure) {
      setPages({ base: rows, rows: current.rows, error: failure.message || 'Could not load older requests.', loading: false });
    } finally { inFlight.current = false; }
  };
  const pagination = hasMore && <div className="activity-actions">
    {current.error && <p role="alert">{current.error}</p>}
    <button type="button" disabled={current.loading} onClick={loadMore}>{current.loading ? 'Loading older requests…' : current.error ? 'Retry older requests' : 'Load older requests'}</button>
  </div>;
  const Heading = embedded ? 'h2' : 'h1';

  if (!embedded) return <MyActivity rows={allRows} error={error} refresh={refresh} now={now} userId={user.id} hasDonor={Boolean(donor)} pagination={pagination} />;

  return (
    <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6">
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
                  <p className="mt-1 text-sm text-gray-600">{request.blood_group} · {formatBloodComponent(request.blood_component)} · {request.units_needed} unit{request.units_needed === 1 ? '' : 's'} · {request.cities?.name || 'City unavailable'}</p>
                  <p className="mt-1 flex items-center gap-2 text-sm capitalize text-gray-600">{request.status === 'active' &&
                    Math.min(new Date(request.expires_at).getTime(), request.needed_by ? new Date(request.needed_by).getTime() : Infinity) <= now
                    ? 'expired' : request.status} · <UrgencyBadge urgency={request.urgency} /></p>
                </div>
                <Link to={`/dashboard/requests/${request.id}`} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50">View request</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pagination}
    </Card>
  );
}
