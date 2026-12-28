import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useVisiblePoll } from '../../app/hooks/useVisiblePoll';
import { getUnreadCount } from '../../services/inbox';

export function InboxLink({ userId, iconOnly = false }) {
  const { pathname, search, hash } = useLocation();
  const state = { inboxReturnTo: `${pathname}${search}${hash}` };
  const [count, setCount] = useState(0);
  const load = useCallback(() => { getUnreadCount(userId).then(setCount).catch(() => setCount(0)); }, [userId]);
  useVisiblePoll(load);
  if (iconOnly) return <Link to="/dashboard/inbox" state={state} className="community-inbox" aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}>
    <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
    {count > 0 && <span className="community-inbox-count" aria-hidden="true">{count}</span>}
  </Link>;
  return <Link to="/dashboard/inbox" state={state} className="px-3 py-2 text-sm font-medium text-gray-600 hover:text-red-700">
    Inbox {count > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white" aria-label={`${count} unread`}>{count}</span>}
  </Link>;
}
