import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDispatchStore, runDispatchStep } from '../../supabase/functions/_shared/dispatch-worker.js';

const time = Date.parse('2026-12-23T10:00:00Z');
function fixture() {
  let progress = null;
  const jobs = new Map();
  const snapshot = { request: { id: 'r', ownerId: 'owner', cityId: 1, bloodGroup: 'O+', status: 'active',
    supportedCity: true, locationConfirmed: true, expiresAt: time + 3600000, units: 2 }, activeAcceptances: 0,
  donors: ['a', 'b'].map((id) => ({ id, cityId: 1, bloodGroup: 'O+', available: true, contactable: true,
    distanceKm: 1, history: 'never' })) };
  return { snapshot: async () => snapshot, progress: async () => progress,
    save: async (id, version, state) => {
      if ((progress?.version ?? null) !== version) return null;
      progress = { version: version == null ? 0 : version + 1, state };
      return progress.version;
    }, job: async (id, donor) => jobs.get(donor) ?? null,
    claim: async (id, donor) => {
      if (jobs.has(donor)) return null;
      jobs.set(donor, { status: 'leased' });
      return 'token';
    }, finish: async (id, donor, token, status) => {
      jobs.set(donor, { status, accepted_at: status === 'accepted' ? new Date(time).toISOString() : null });
      return true;
    }, jobs, data: snapshot };
}

test('requires a delivery adapter and sends each donor once before waiting', async () => {
  const store = fixture();
  await assert.rejects(runDispatchStep({ store, requestId: 'r' }), /adapter/);
  const sent = [];
  const run = () => runDispatchStep({ store, requestId: 'r', now: () => time,
    authorizeAndSend: async ({ donorId }) => { sent.push(donorId); return 'accepted'; } });
  assert.equal((await run()).type, 'recorded');
  assert.equal((await run()).type, 'recorded');
  assert.deepEqual(await run(), { type: 'wait', until: time + 60000 });
  assert.deepEqual(sent, ['a', 'b']);
  store.data.activeAcceptances = 2;
  assert.equal((await run()).type, 'paused');
});

test('recovers a completed job after a cursor write failure without resending', async () => {
  const store = fixture();
  const save = store.save;
  store.save = async () => null;
  let sends = 0;
  const run = () => runDispatchStep({ store, requestId: 'r', now: () => time,
    authorizeAndSend: async () => { sends++; return 'accepted'; } });
  assert.equal((await run()).type, 'retry');
  store.save = save;
  assert.equal((await run()).type, 'recorded');
  assert.equal(sends, 1);
});

test('store paginates and treats missing donation history as unknown', async () => {
  const calls = [];
  const client = { rpc: async (name, args) => {
    calls.push([name, args]);
    if (name === 'dispatch_request_snapshot') return { data: { latitude: 24, longitude: 67, activeAcceptances: 0 } };
    const data = args.p_after ? [{ donor_id: 'last', city_id: 1, blood_group: 'O+', last_donation_date: null,
      latitude: null, longitude: null }] : Array.from({ length: 200 }, (_, i) => ({ donor_id: String(i), city_id: 1,
      blood_group: 'O+', last_donation_date: '2025-01-01', latitude: 24, longitude: 67 }));
    return { data };
  } };
  const result = await createDispatchStore(client).snapshot('r');
  assert.equal(result.donors.length, 201);
  assert.equal(result.donors[0].distanceKm, 0);
  assert.equal(result.donors[200].distanceKm, null);
  assert.equal(result.donors[200].history, 'unknown');
  assert.equal(calls[2][1].p_after, '199');
});
