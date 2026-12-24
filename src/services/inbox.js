import { isMockDataMode } from '../lib/dataSource';
import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export async function getInbox(userId) {
  if (isMockDataMode) return [];
  return unwrap(await supabase.from('notifications').select('id, request_id, kind, status, created_at')
    .eq('recipient_id', userId).eq('channel', 'in_app').order('created_at', { ascending: false }).limit(100), 'Could not load your inbox.');
}

export async function getUnreadCount(userId) {
  if (isMockDataMode) return 0;
  const result = await supabase.from('notifications').select('id', { count: 'exact', head: true })
    .eq('recipient_id', userId).eq('channel', 'in_app').eq('status', 'queued');
  unwrap(result, 'Could not load unread count.');
  return result.count ?? 0;
}

export async function markInboxRead(userId, id = null) {
  if (isMockDataMode) return [];
  let query = supabase.from('notifications').update({ status: 'read' })
    .eq('recipient_id', userId).eq('channel', 'in_app').eq('status', 'queued');
  if (id) query = query.eq('id', id);
  return unwrap(await query, 'Could not mark notifications read.');
}

export const INBOX_TITLES = {
  new_request: 'A matching blood request is available', accepted: 'A donor accepted your request',
  withdrawn: 'A donor withdrew', cancelled: 'A request was cancelled',
  fulfilled: 'A request was fulfilled', expired: 'A request expired',
};
