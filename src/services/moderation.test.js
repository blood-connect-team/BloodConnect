import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let moderation;
let supabase;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  moderation = await server.ssrLoadModule('/src/services/moderation.js');
  ({ supabase } = await server.ssrLoadModule('/src/lib/supabase.js'));
});

after(async () => {
  await server?.close();
});

test('moderation service validates action and note length before calling RPC', async () => {
  await assert.rejects(() => moderation.moderateReportedRequest('id', 'auto_ban', ''), /valid moderation action/);
  await assert.rejects(() => moderation.moderateReportedRequest('id', 'hide_request', 'a'.repeat(501)), /500 characters/);
});

test('moderation service calls admin RPCs with bounded parameters', async () => {
  const originalRpc = supabase.rpc;
  const calls = [];
  supabase.rpc = async (name, args) => {
    calls.push([name, args]);
    return { data: name === 'list_moderation_reports' ? [] : { action: 'hide_request' }, error: null };
  };
  try {
    await moderation.listModerationReports('open');
    await moderation.moderateReportedRequest('00000000-0000-4000-c033-000000000001', 'hide_request', '  Verified spam  ');
    assert.deepEqual(calls[0], ['list_moderation_reports', { p_status: 'open' }]);
    assert.deepEqual(calls[1], [
      'moderate_reported_request',
      {
        p_report_id: '00000000-0000-4000-c033-000000000001',
        p_action: 'hide_request',
        p_note: 'Verified spam',
      },
    ]);
  } finally {
    supabase.rpc = originalRpc;
  }
});
