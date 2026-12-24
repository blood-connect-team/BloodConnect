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
