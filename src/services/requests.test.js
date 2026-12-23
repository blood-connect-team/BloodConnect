import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let services;
let supabase;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  services = await server.ssrLoadModule('/src/services/requests.js');
  ({ supabase } = await server.ssrLoadModule('/src/lib/supabase.js'));
});
after(async () => { await server?.close(); });

async function queryCalls(action, data = []) {
  const calls = [];
  const original = supabase.from;
  const query = {};
  for (const method of ['select', 'eq', 'insert', 'update']) query[method] = (...args) => { calls.push([method, ...args]); return query; };
  for (const method of ['order', 'single', 'maybeSingle']) query[method] = async (...args) => { calls.push([method, ...args]); return { data, error: null }; };
  supabase.from = (table) => { calls.push(['from', table]); return query; };
  try { return { calls, result: await action() }; }
  finally { supabase.from = original; }
}

const owner = '00000000-0000-4000-a025-000000000001';
const requestId = '00000000-0000-4000-b025-000000000001';

test('withdraw and re-accept update the existing donor/request row', async () => {
  for (const status of ['withdrawn', 'accepted']) {
    const { calls } = await queryCalls(() => services.setMyResponse(owner, requestId, status, true));
    assert.deepEqual(calls.find((call) => call[0] === 'update'), ['update', { status }]);
    assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'request_id' && call[2] === requestId));
    assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'donor_id' && call[2] === owner));
    assert.equal(calls.filter((call) => call[0] === 'insert').length, 0);
  }
});

test('My Requests query is owner-scoped and excludes private detail fields', async () => {
  const { calls } = await queryCalls(() => services.getMyRequests(owner));
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'requester_id' && call[2] === owner));
  const columns = calls.find((call) => call[0] === 'select')[1];
  assert.doesNotMatch(columns, /patient_reference|contact_phone/);
  assert.match(columns, /needed_by/);
});

test('detail query requires both request ID and current owner', async () => {
  const { calls } = await queryCalls(() => services.getMyRequest(owner, requestId), null);
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'requester_id' && call[2] === owner));
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'id' && call[2] === requestId));
  const malformed = await queryCalls(() => services.getMyRequest(owner, 'not-a-request'));
  assert.equal(malformed.result, null);
  assert.equal(malformed.calls.length, 0);
});

test('response history calls the donor-scoped database function', async () => {
  const calls = [];
  const original = supabase.rpc;
  supabase.rpc = async (...args) => { calls.push(args); return { data: [{ response_id: 'response-1' }], error: null }; };
  try {
    const result = await services.getMyResponseHistory();
    assert.deepEqual(result, [{ response_id: 'response-1' }]);
    assert.deepEqual(calls, [['get_my_response_history']]);
  } finally {
    supabase.rpc = original;
  }
});

test('response history reports a readable fallback error', async () => {
  const original = supabase.rpc;
  supabase.rpc = async () => ({ data: null, error: { message: '' } });
  try {
    await assert.rejects(() => services.getMyResponseHistory(), /Could not load your response history\./);
  } finally {
    supabase.rpc = original;
  }
});

test('create persists explicit Normal, optional deadline/address/private fields and confirmed coordinates', async () => {
  const form = {
    hospital: ' Test Hospital ', patientReference: ' Private label ', bloodGroup: 'O+', urgency: 'normal', cityId: '1', units: '1',
    contactPhone: '+923000000000', notes: ' Test directions ', address: ' Test campus ', neededBy: '2027-01-01T12:00:00Z',
    latitude: '24', longitude: '67', pinConfirmed: true,
  };
  const { calls } = await queryCalls(() => services.createRequest(owner, form, requestId), { id: requestId });
  const payload = calls.find((call) => call[0] === 'insert')[1];
  assert.equal(payload.requester_id, owner);
  assert.equal(payload.urgency, 'normal');
  assert.equal(payload.units_needed, 1);
  assert.equal(payload.hospital_address, 'Test campus');
  assert.equal(payload.patient_reference, 'Private label');
  assert.equal(payload.needed_by, '2027-01-01T12:00:00.000Z');
  assert.equal(payload.hospital_latitude, 24);
  assert.equal(payload.hospital_longitude, 67);
  assert.equal(payload.hospital_pin_confirmed, true);
  assert.equal(payload.idempotency_key, requestId);
  assert.equal(calls.find((call) => call[0] === 'select')[1], 'id, expires_at');
});
