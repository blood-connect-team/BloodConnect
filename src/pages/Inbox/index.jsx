import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { useVisiblePoll } from '../../app/hooks/useVisiblePoll';
import { getInbox, INBOX_TITLES, markInboxRead } from '../../services/inbox';
import { formatBloodComponent } from '../../services/request-options';
import { Card } from '../../components/common/Card';

export default function Inbox() {
  const { user } = useAuth();
  const load = useCallback(() => getInbox(user.id), [user.id]);
  const { data, error, refresh } = useAsyncResource(user.id, load);
  useVisiblePoll(refresh);
  const mark = async (id) => {
    try { await markInboxRead(user.id, id); refresh(); }
    catch (e) { toast.error(e.message); }
  };
  return <Card as="section" className="mx-auto max-w-3xl rounded-3xl p-5 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold text-gray-900">Private inbox</h1>
      <button type="button" onClick={() => mark(null)} className="text-sm font-bold text-red-700 underline">Mark all read</button>
    </div>
    {error ? <p role="alert" className="mt-4 text-red-700">{error} <button type="button" onClick={refresh} className="underline">Retry</button></p>
      : data === null ? <p role="status" className="mt-4">Loading inbox…</p>
        : data.length === 0 ? <p className="mt-4 text-gray-600">Your inbox is empty.</p>
          : <ul className="mt-5 space-y-3">{data.map((item) => <li key={item.id} className="rounded-xl border border-gray-200 p-4">
            <h2 className="font-bold text-gray-900">{INBOX_TITLES[item.kind] || 'Blood Connect update'}</h2>
            {item.kind === 'new_request' && item.blood_component && (
              <p className="mt-1 text-sm text-gray-700">Needed: {formatBloodComponent(item.blood_component)}</p>
            )}
            <p className="text-xs text-gray-600">{new Date(item.created_at).toLocaleString()} · {item.status === 'read' ? 'Read' : 'Unread'}</p>
            <div className="mt-2 flex gap-4 text-sm font-bold text-red-700 underline">
              <Link to="/dashboard">Open dashboard</Link>
              {item.status !== 'read' && <button type="button" onClick={() => mark(item.id)}>Mark read</button>}
            </div>
          </li>)}</ul>}
  </Card>;
}
