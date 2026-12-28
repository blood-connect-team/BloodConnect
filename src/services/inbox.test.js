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

test('optional enrichment failure leaves notifications available; primary failure still rejects', async () => {
  const from = supabase.from;
  const rpc = supabase.rpc;
  const items = [{ id: '1', request_id: 'a', kind: 'new_request' }];
  const query = {
    select() { return query; }, eq() { return query; }, order() { return query; },
    async limit() { return { data: items, error: null }; },
  };
  supabase.from = () => query;
  supabase.rpc = () => ({ select() { return { async in() { return { data: null, error: { message: 'NetworkError' } }; } }; } });
  try {
    assert.deepEqual(await inbox.getInbox('test-user'), items);
    query.limit = async () => ({ data: null, error: { message: 'NetworkError' } });
    await assert.rejects(inbox.getInbox('test-user'), /Network problem/);
  } finally { supabase.from = from; supabase.rpc = rpc; }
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
