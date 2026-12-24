import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export const REPORT_REASONS = [
  { value: 'fake_request', label: 'Possible fake request' },
  { value: 'asked_for_money', label: 'Someone asked for money' },
  { value: 'abusive', label: 'Abusive behaviour' },
  { value: 'duplicate', label: 'Duplicate request' },
  { value: 'other', label: 'Other concern' },
];

export async function reportRequest(userId, requestId, reason, details) {
  if (!REPORT_REASONS.some((item) => item.value === reason)) throw new Error('Choose a reason to report.');
  if (details.length > 500) throw new Error('Keep details within 500 characters.');
  return unwrap(await supabase.from('reports').insert({
    reporter_id: userId, request_id: requestId, reason, details: details.trim() || null,
  }), 'Could not submit your report.');
}
