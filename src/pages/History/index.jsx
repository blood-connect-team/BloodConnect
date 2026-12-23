import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMyResponseHistory } from '../../services/requests';
import { summarizeResponseHistory } from '../../utils/responseHistory';
import { Card } from '../../components/common/Card';

export default function History() {
  const { user, donor } = useAuth();
  const loadHistory = useCallback(() => getMyResponseHistory(), []);
  const { status, data: rows, error, refresh } = useAsyncResource(user.id, loadHistory);

  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="text-sm font-bold text-red-700 underline">Back to dashboard</Link>
          <h1 className="mt-3 text-2xl font-extrabold text-gray-900 sm:text-3xl">Your response history</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">
            Only your own donor responses are shown here. Requester contacts, private references, notes and erased request details are never included.
          </p>
        </div>
        <button type="button" onClick={refresh} disabled={status === 'loading'} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 disabled:text-gray-400">
          Refresh history
        </button>
      </div>

      <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6">
        {error ? (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button>
          </div>
        ) : status === 'loading' || rows === null ? (
          <p role="status" className="py-6 text-sm text-gray-600">Loading your response history...</p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-sm text-gray-600">
            {donor ? 'You have not responded to any requests yet.' : 'No donor responses yet. Only donor responses are recorded here.'}
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((item) => {
              const row = summarizeResponseHistory(item);
              return (
                <li key={item.response_id} className="rounded-2xl border border-gray-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words font-bold text-gray-900">{row.hospital}</h2>
                      <p className="mt-1 text-sm text-gray-600">
                        {row.removed ? 'Request details are no longer available; only your own response record remains.' : `${row.bloodGroup} · ${row.city}`}
                      </p>
                    </div>
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700">{row.requestStatus}</span>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">Date responded</dt>
                      <dd className="mt-0.5 text-gray-900">{row.date}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">Hospital</dt>
                      <dd className="mt-0.5 break-words text-gray-900">{row.hospital}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">City</dt>
                      <dd className="mt-0.5 text-gray-900">{row.city}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">Blood group</dt>
                      <dd className="mt-0.5 text-gray-900">{row.bloodGroup}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">Your response</dt>
                      <dd className="mt-0.5 text-gray-900">{row.responseStatus}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">Request status</dt>
                      <dd className="mt-0.5 text-gray-900">{row.requestStatus}</dd>
                    </div>
                  </dl>
                  {row.canOpenDashboard && (
                    <Link to="/dashboard" className="mt-4 inline-block text-sm font-bold text-red-700 underline">
                      Open dashboard for current contact details
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-gray-500">
        Accepting a request is not a confirmed donation or a medical eligibility check. Your response is shown as you recorded it; a requester-confirmed donation, when available, is separate.
      </p>
    </section>
  );
}
