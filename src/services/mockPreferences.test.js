import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('quiet-hours service stays offline in explicit mock mode', async () => {
  const server = await createServer({ envFile: false, define: { 'import.meta.env.VITE_DATA_SOURCE': '"mock"' },
    server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  try {
    const { isMockDataMode } = await server.ssrLoadModule('/src/lib/dataSource.js');
    assert.equal(isMockDataMode, true);
    const { supabase } = await server.ssrLoadModule('/src/lib/supabase.js');
    supabase.from = () => assert.fail('Synthetic preference update must not reach Supabase.');
    const { mockStore } = await server.ssrLoadModule('/src/services/mockStore.js');
    const { setQuietHours } = await server.ssrLoadModule('/src/services/profile.js');
    const result = await setQuietHours(mockStore.getUser().id, { enabled: true, start: '21:00', end: '06:00' });
    assert.equal(result.quiet_hours_enabled, true);
    assert.equal(mockStore.getMyDonor(mockStore.getUser().id).quiet_hours_start, '21:00');
  } finally { await server.close(); }
});
