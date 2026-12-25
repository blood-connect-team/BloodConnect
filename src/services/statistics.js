import { isMockDataMode } from '../lib/dataSource';
import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export async function getPublicStats() {
  if (isMockDataMode) return null;
  const rows = unwrap(await supabase.rpc('public_stats'), 'Could not load public statistics.');
  return rows?.[0] ?? null;
}
