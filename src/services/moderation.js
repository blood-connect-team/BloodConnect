import { supabase } from '../lib/supabase';
import { unwrap } from './errors';
import { isRequestId } from '../utils/requestForm';

export const MODERATION_ACTIONS = [
  { id: 'mark_reviewed', label: 'Mark reviewed' },
  { id: 'dismiss_report', label: 'Dismiss report' },
  { id: 'hide_request', label: 'Hide request' },
  { id: 'close_request', label: 'Close request' },
];

export const MODERATION_PAGE_SIZE = 50;

export async function listModerationReports(status = null, cursor = null) {
  if (status && !['open', 'reviewed', 'actioned', 'dismissed'].includes(status)) throw new Error('Invalid report status.');
  if (cursor && (!isRequestId(cursor.report_id) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.report_created_at))) {
    throw new Error('Invalid moderation cursor.');
  }
  let query = supabase.rpc('list_moderation_reports', { p_status: status || null }, cursor ? {} : { count: 'exact' })
    .order('report_created_at', { ascending: false }).order('report_id', { ascending: false });
  if (cursor) query = query.or(`report_created_at.lt.${cursor.report_created_at},and(report_created_at.eq.${cursor.report_created_at},report_id.lt.${cursor.report_id})`);
  const result = await query.limit(MODERATION_PAGE_SIZE);
  return { rows: unwrap(result, 'Could not load moderation reports.') ?? [], total: result.count ?? null };
}

export async function moderateReportedRequest(reportId, action, note = '') {
  if (!MODERATION_ACTIONS.some((item) => item.id === action)) {
    throw new Error('Choose a valid moderation action.');
  }
  const trimmed = String(note ?? '').trim();
  if (trimmed.length > 500) {
    throw new Error('Keep moderation notes within 500 characters.');
  }
  return unwrap(
    await supabase.rpc('moderate_reported_request', {
      p_report_id: reportId,
      p_action: action,
      p_note: trimmed || null,
    }),
    'Could not apply moderation action.',
  );
}

export async function listModerationAuditLogs(limit = 20) {
  return unwrap(
    await supabase
      .from('admin_audit_logs')
      .select('id, action, report_id, request_id, note, created_at')
      .order('created_at', { ascending: false })
      .limit(limit),
    'Could not load audit logs.',
  ) ?? [];
}
