import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useVisiblePoll } from '../../app/hooks/useVisiblePoll';
import { getUnreadCount } from '../../services/inbox';

export function InboxLink({ userId }) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => { getUnreadCount(userId).then(setCount).catch(() => setCount(0)); }, [userId]);
  useVisiblePoll(load);
  return <Link to="/dashboard/inbox" className="px-3 py-2 text-sm font-medium text-gray-600 hover:text-red-700">
    Inbox {count > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white" aria-label={`${count} unread`}>{count}</span>}
  </Link>;
}
