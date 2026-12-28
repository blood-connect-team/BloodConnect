import { isMockDataMode } from '../lib/dataSource';
import { supabase } from '../lib/supabase';
import { unwrap } from './errors';
import { isRequestId } from '../utils/requestForm';

export const INBOX_PAGE_SIZE = 100;

export async function getInbox(userId, cursor = null) {
  if (isMockDataMode) return [];
  let query = supabase.from('notifications').select('id, request_id, kind, status, created_at')
    .eq('recipient_id', userId).eq('channel', 'in_app')
    .order('created_at', { ascending: false }).order('id', { ascending: false });
  if (cursor) {
    if (!isRequestId(cursor.id) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.created_at)) {
      throw new Error('Invalid inbox cursor.');
    }
    query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  }
  const items = unwrap(await query.limit(INBOX_PAGE_SIZE), 'Could not load your inbox.') ?? [];
  const requestIds = [...new Set((items ?? []).filter((item) => item.kind === 'new_request' && item.request_id)
    .map((item) => item.request_id))];
  if (!requestIds.length) return items ?? [];

  // The matching RPC only returns requests the current donor may still access.
  let requests;
  try {
    requests = unwrap(await supabase.rpc('get_active_requests_for_me')
      .select('id, blood_component').in('id', requestIds), 'Could not load matching request details.');
  } catch {
    // Request labels are optional. Keep the authorized notification list usable.
    return items;
  }
  const components = new Map((requests ?? []).map((request) => [request.id, request.blood_component]));
  return items.map((item) => item.kind === 'new_request' && components.has(item.request_id)
    ? { ...item, blood_component: components.get(item.request_id) }
    : item);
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
  withdrawn: 'A donor withdrew', updated: 'An accepted request was updated', cancelled: 'A request was cancelled',
  fulfilled: 'A request was fulfilled', expired: 'A request expired',
};
