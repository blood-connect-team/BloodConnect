import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export const MODERATION_ACTIONS = [
  { id: 'mark_reviewed', label: 'Mark reviewed' },
  { id: 'dismiss_report', label: 'Dismiss report' },
  { id: 'hide_request', label: 'Hide request' },
  { id: 'close_request', label: 'Close request' },
];

export async function listModerationReports(status = null) {
  return unwrap(
    await supabase.rpc('list_moderation_reports', { p_status: status || null }),
    'Could not load moderation reports.',
  ) ?? [];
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
