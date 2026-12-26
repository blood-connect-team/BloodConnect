import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let services;
let supabase;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  services = await server.ssrLoadModule('/src/services/profile.js');
  ({ supabase } = await server.ssrLoadModule('/src/lib/supabase.js'));
});
after(async () => { await server?.close(); });

test('stale new-profile retry updates only the same account after the first insert committed', async () => {
  const original = supabase.from;
  const uid = '00000000-0000-4000-a210-000000000001';
  let stored = null;
  let mode;
  let payload;
  let updates = 0;
  const query = {
    insert(value) { mode = 'insert'; payload = value; return query; },
    upsert(value, options) {
      assert.deepEqual(options, { onConflict: 'id', ignoreDuplicates: true });
      mode = 'ignore'; payload = value; return query;
    },
    update(value) { mode = 'update'; payload = value; updates++; return query; },
    eq(column, value) { assert.equal(column, 'id'); assert.equal(value, uid); return query; },
    select() { return query; },
    async maybeSingle() {
      if (stored && mode === 'ignore') return { data: null, error: null };
      return query.single();
    },
    async single() {
      if (stored && mode === 'insert') return { data: null, error: { code: '23505', message: 'duplicate profiles primary key' } };
      if (mode === 'update') assert.deepEqual(Object.keys(payload).sort(), ['full_name', 'phone']);
      stored = { ...stored, id: uid, ...payload };
      return { data: stored, error: null };
    },
  };
  supabase.from = (table) => { assert.equal(table, 'profiles'); return query; };
  try {
    await services.saveProfile(uid, { fullName: 'Synthetic First', phone: '+923000000001' }, false);
    const retried = await services.saveProfile(uid, { fullName: 'Synthetic Retried', phone: '+923000000001' }, false);
    assert.equal(retried.full_name, 'Synthetic Retried');
    assert.equal(updates, 1);
  } finally { supabase.from = original; }
});

test('donor save persists or clears the optional pause date', async () => {
  const original = supabase.from;
  const payloads = [];
  const query = {
    upsert(payload) { payloads.push(payload); return query; },
    select() { return query; },
    async single() { return { data: {}, error: null }; },
  };
  supabase.from = (table) => { assert.equal(table, 'donors'); return query; };
  try {
    const donor = { bloodGroup: 'O+', cityId: '1', available: true };
    await services.saveDonor('00000000-0000-4000-a036-000000000001', { ...donor, availableFrom: '2027-01-01' });
    await services.saveDonor('00000000-0000-4000-a036-000000000001', { ...donor, availableFrom: '' });
    assert.equal(payloads[0].available_from, '2027-01-01');
    assert.equal(payloads[1].available_from, null);
  } finally {
    supabase.from = original;
  }
});

test('email preference, quiet hours, and unsubscribe stay isolated from availability', async () => {
  const originalFrom = supabase.from;
  const originalRpc = supabase.rpc;
  const updates = [];
  const rpcCalls = [];
  const query = {
    update(payload) { updates.push(payload); return query; },
    eq() { return query; },
    select() { return query; },
    async single() { return { data: {}, error: null }; },
  };
  supabase.from = (table) => { assert.equal(table, 'donors'); return query; };
  supabase.rpc = async (name, args) => { rpcCalls.push([name, args]); return { data: true, error: null }; };
  try {
    const uid = '00000000-0000-4000-a035-000000000001';
    await services.setEmailPreference(uid, false);
    await services.setQuietHours(uid, { enabled: true, start: '22:00', end: '07:00' });
    const unsubResult = await services.unsubscribeFromEmailAlerts('00000000-0000-4000-a035-000000000099');
    assert.deepEqual(updates[0], { notify_email: false });
    assert.equal('available' in updates[0], false);
    assert.deepEqual(updates[1], { quiet_hours_enabled: true, quiet_hours_start: '22:00', quiet_hours_end: '07:00' });
    assert.equal(unsubResult, true);
    assert.deepEqual(rpcCalls[0], ['unsubscribe_from_email_alerts', { p_token: '00000000-0000-4000-a035-000000000099' }]);
  } finally {
    supabase.from = originalFrom;
    supabase.rpc = originalRpc;
  }
});
