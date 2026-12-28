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

test('inbox enriches only new requests still returned by the matching RPC', async () => {
  const from = supabase.from;
  const rpc = supabase.rpc;
  const items = [
    { id: '1', request_id: 'a', kind: 'new_request' },
    { id: '2', request_id: 'b', kind: 'new_request' },
    { id: '3', request_id: 'c', kind: 'accepted' },
  ];
  const query = {
    select() { return query; }, eq() { return query; }, order() { return query; },
    async limit() { return { data: items, error: null }; },
  };
  supabase.from = () => query;
  supabase.rpc = (name) => {
    assert.equal(name, 'get_active_requests_for_me');
    return {
      select(columns) {
        assert.equal(columns, 'id, blood_component');
        return { async in(column, ids) {
          assert.equal(column, 'id');
          assert.deepEqual(ids, ['a', 'b']);
          return { data: [{ id: 'a', blood_component: 'platelets' }], error: null };
        } };
      },
    };
  };
  try {
    assert.deepEqual(await inbox.getInbox('test-user'), [
      { ...items[0], blood_component: 'platelets' }, items[1], items[2],
    ]);
  } finally { supabase.from = from; supabase.rpc = rpc; }
});
