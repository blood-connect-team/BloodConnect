import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let inbox;
let supabase;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  inbox = await server.ssrLoadModule('/src/services/inbox.js');
  ({ supabase } = await server.ssrLoadModule('/src/lib/supabase.js'));
});

test('inbox uses a stable timestamp and id cursor for equal timestamps', async () => {
  const original = supabase.from;
  const calls = [];
  const query = {
    select() { return query; }, eq() { return query; },
    order(...args) { calls.push(['order', ...args]); return query; },
    or(value) { calls.push(['or', value]); return query; },
    async limit(size) { calls.push(['limit', size]); return { data: [], error: null }; },
  };
  supabase.from = () => query;
  const cursor = { id: '00000000-0000-4000-a001-000000000001', created_at: '2026-12-28T10:00:00.123456+00:00' };
  try {
    assert.deepEqual(await inbox.getInbox('test-user', cursor), []);
    assert.deepEqual(calls, [
      ['order', 'created_at', { ascending: false }], ['order', 'id', { ascending: false }],
      ['or', `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`],
      ['limit', 100],
    ]);
    await assert.rejects(inbox.getInbox('test-user', { ...cursor, id: 'invalid' }), /Invalid inbox cursor/);
  } finally { supabase.from = original; }
});
after(async () => { await server?.close(); });
