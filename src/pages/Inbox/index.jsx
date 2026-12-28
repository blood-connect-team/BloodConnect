import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bell, CheckCircle2, HandHeart, LockKeyhole, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { useVisiblePoll } from '../../app/hooks/useVisiblePoll';
import { getInbox, getUnreadCount, INBOX_PAGE_SIZE, INBOX_TITLES, markInboxRead } from '../../services/inbox';
import { formatBloodComponent } from '../../services/request-options';
import { Logo } from '../../components/common/Logo';
import { safeNext } from '../../utils/safeNext';
import './inbox.css';

const kinds = {
  new_request: { icon: Bell, description: 'A matching blood request is available. Review nearby requests on Home.' },
  accepted: { icon: HandHeart, description: 'A donor offered to help with your request. Review it in My Activity.' },
  withdrawn: { icon: HandHeart, description: 'A donor withdrew their response to your request.' },
  updated: { icon: Bell, description: 'An accepted request was updated. Review Donor Responses in My Activity.' },
  cancelled: { icon: CheckCircle2, description: 'A request was cancelled.' },
  fulfilled: { icon: CheckCircle2, description: 'A request was marked fulfilled.' },
  expired: { icon: CheckCircle2, description: 'A request has expired.' },
};

function timeLabel(value, now) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return 'Time unavailable';
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 2880) return 'Yesterday';
  return new Date(value).toLocaleDateString();
}

function InboxItem({ item, now, busy, onMark }) {
  const unread = item.status !== 'read';
  const info = kinds[item.kind] || { icon: Shield, description: 'A private BloodConnect update is available.' };
  const Icon = info.icon;
  return <li className={'inbox-card ' + (unread ? 'inbox-unread' : '')}>
    <span className="inbox-icon"><Icon size={21} aria-hidden="true" /></span>
    <div className="inbox-item-content">
      <div className="inbox-item-title">
        {unread && <span className="inbox-dot" aria-label="Unread" />}
        <h2>{INBOX_TITLES[item.kind] || 'BloodConnect update'}</h2>
        {item.kind === 'new_request' && item.blood_component && <span className="inbox-tag">{formatBloodComponent(item.blood_component)}</span>}
      </div>
      <p>{info.description}</p>
      <time dateTime={item.created_at}>{timeLabel(item.created_at, now)}</time>
    </div>
    <div className="inbox-item-actions">
      {unread && <button type="button" disabled={busy} onClick={() => onMark(item.id)}>Mark as Read</button>}
      <Link to={item.kind === 'new_request' ? '/home' : item.kind === 'updated' ? '/dashboard/requests?tab=responses' : '/dashboard/requests'}>
        {item.kind === 'new_request' ? 'Open Home' : item.kind === 'updated' ? 'Open Donor Responses' : 'Open My Activity'} <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
  </li>;
}

export default function Inbox() {
  const { user } = useAuth();
  const { state } = useLocation();
  const returnTo = safeNext(state?.inboxReturnTo);
  const backTo = returnTo.split(/[?#]/)[0].replace(/\/$/, '').toLowerCase() === '/dashboard/inbox' ? '/home' : returnTo;
  const load = useCallback(() => getInbox(user.id), [user.id]);
  const loadCount = useCallback(() => getUnreadCount(user.id), [user.id]);
  const { data, error, backgroundError, refresh, revalidate } = useAsyncResource(user.id, load);
  const { data: unreadCount, refresh: refreshCount, revalidate: revalidateCount } = useAsyncResource(user.id, loadCount);
  const [busy, setBusy] = useState(false);
  const [pagination, setPagination] = useState({ userId: user.id, pages: [], error: '', loading: false });
  const pages = pagination.userId === user.id ? pagination.pages : [];
  const pageError = pagination.userId === user.id ? pagination.error : '';
  const loadingMore = pagination.userId === user.id && pagination.loading;
  const [now, setNow] = useState(() => Date.now());
  const refreshAll = useCallback(() => { refresh(); refreshCount(); }, [refresh, refreshCount]);
  const poll = useCallback(() => { revalidate(); revalidateCount(); }, [revalidate, revalidateCount]);
  useVisiblePoll(poll, 60000, false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const mark = async (id) => {
    if (busy) return;
    setBusy(true);
    try {
      await markInboxRead(user.id, id);
      setPagination({ userId: user.id, pages: [], error: '', loading: false });
      refreshAll();
    }
    catch (failure) { toast.error(failure.message); }
    finally { setBusy(false); }
  };
  const lastPage = pages.at(-1) ?? data;
  const hasMore = lastPage?.length === INBOX_PAGE_SIZE;
  const byId = new Map();
  for (const item of [...(data ?? []), ...pages.flat()]) if (!byId.has(item.id)) byId.set(item.id, item);
  const items = [...byId.values()];
  const loadMore = async () => {
    if (!lastPage?.length || loadingMore || busy) return;
    const cursor = lastPage.at(-1);
    setPagination({ userId: user.id, pages, error: '', loading: true });
    try {
      const next = await getInbox(user.id, { id: cursor.id, created_at: cursor.created_at });
      setPagination({ userId: user.id, pages: [...pages, next], error: '', loading: false });
    } catch (failure) {
      setPagination({ userId: user.id, pages, error: failure.message || 'Could not load older notifications.', loading: false });
    }
  };
  const hasUnread = unreadCount > 0 || items.some((item) => item.status !== 'read');

  return <div className="inbox-screen">
    <header className="inbox-header"><div className="inbox-header-inner">
      <Link to={backTo} replace className="inbox-back" aria-label="Back to previous page"><ArrowLeft size={20} /></Link>
      <div className="inbox-heading"><div><h1>Inbox</h1>{unreadCount > 0 && <span className="inbox-tag">{unreadCount} Unread</span>}</div>
        <span className="inbox-urdu" lang="ur" dir="rtl">اطلاعات</span></div>
      <div className="inbox-logo"><Logo variant="compact" /></div>
      <button type="button" className="inbox-mark-all" disabled={busy || loadingMore || !hasUnread} onClick={() => mark(null)}>Mark All Read</button>
    </div></header>
    <div className="inbox-container">
      <div className="inbox-toolbar">
        <p className="inbox-privacy"><LockKeyhole size={15} aria-hidden="true" /> Private updates only. Donor phone numbers and patient details stay hidden.</p>
        <button type="button" className="inbox-mark-all" disabled={busy || loadingMore || !hasUnread} onClick={() => mark(null)}>Mark All Read</button>
      </div>
      <p className="inbox-pagination-note">Mark All Read applies to every notification, including older ones.</p>
      {backgroundError && <p role="status" className="inbox-state">Inbox refresh failed. Your loaded notifications are still shown. <button type="button" onClick={poll}>Retry refresh</button></p>}
      {error ? <div className="inbox-state" role="alert">{error} <button type="button" onClick={refreshAll}>Retry</button></div>
        : data === null ? <p className="inbox-state" role="status">Loading inbox…</p>
          : items.length === 0 ? <p className="inbox-state">Your inbox is empty.</p>
            : <ul className="inbox-list">{items.map((item) => <InboxItem key={item.id} item={item} now={now} busy={busy || loadingMore} onMark={mark} />)}</ul>}
      {!error && pageError && <p role="alert" className="inbox-state">{pageError}</p>}
      {!error && hasMore && <button type="button" className="inbox-load-more" disabled={busy || loadingMore} onClick={loadMore}>
        {loadingMore ? 'Loading older notifications…' : pageError ? 'Retry older notifications' : 'Load older notifications'}
      </button>}
    </div>
  </div>;
}
