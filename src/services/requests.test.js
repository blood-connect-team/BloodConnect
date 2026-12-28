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
  for (const method of ['select', 'eq', 'insert', 'update', 'gt', 'gte', 'or', 'order', 'limit']) query[method] = (...args) => { calls.push([method, ...args]); return query; };
  for (const method of ['single', 'maybeSingle']) query[method] = async (...args) => { calls.push([method, ...args]); return { data, error: null }; };
  supabase.from = (table) => { calls.push(['from', table]); return query; };
  try { return { calls, result: await action() }; }
  finally { supabase.from = original; }
}

const owner = '00000000-0000-4000-a025-000000000001';
const requestId = '00000000-0000-4000-b025-000000000001';

test('reports store only the chosen private reason and bounded details', async () => {
  const { reportRequest } = await server.ssrLoadModule('/src/services/reports.js');
  const original = supabase.from;
  const calls = [];
  supabase.from = (table) => ({ async insert(data) { calls.push([table, data]); return { data: null, error: null }; } });
  try {
    await assert.rejects(reportRequest(owner, requestId, '', ''), /Choose a reason/);
    await assert.rejects(reportRequest(owner, requestId, 'other', 'x'.repeat(501)), /500/);
    await reportRequest(owner, requestId, 'asked_for_money', '  Synthetic concern  ');
    assert.deepEqual(calls, [['reports', { reporter_id: owner, request_id: requestId, reason: 'asked_for_money', details: 'Synthetic concern' }]]);
  } finally { supabase.from = original; }
});

test('matching requests load every page with a stable order', async () => {
  const original = supabase.rpc;
  const ranges = [];
  const ordering = [];
  supabase.rpc = (name) => {
    assert.equal(name, 'get_active_requests_for_me');
    const query = {
      order(...args) { ordering.push(args); return query; },
      async range(start, end) {
        ranges.push([start, end]);
        return { data: Array.from({ length: start === 0 ? 200 : 5 }, (_, index) => ({ id: start + index })), error: null };
      },
    };
    return query;
  };
  try {
    assert.equal((await services.getMatchingRequests()).length, 205);
    assert.deepEqual(ranges, [[0, 199], [200, 399]]);
    assert.deepEqual(ordering.slice(0, 3), [['urgency'], ['created_at', { ascending: false }], ['id']]);
  } finally { supabase.rpc = original; }
});

test('incoming request and active responses query only authorized filtered rows', async () => {
  const original = supabase.rpc;
  const calls = [];
  const matches = Array.from({ length: 805 }, (_, index) => ({
    id: index === 400 ? requestId : String(index), my_response: index === 400 ? 'accepted' : null,
  }));
  supabase.rpc = (name) => {
    calls.push(['rpc', name]);
    let filter;
    const query = {
      eq(column, value) { filter = [column, value]; calls.push(['eq', column, value]); return query; },
      order() { return query; },
      async maybeSingle() { calls.push(['single']); return { data: matches.find((row) => row[filter[0]] === filter[1]) ?? null, error: null }; },
      async range(start, end) {
        calls.push(['range', start, end]);
        return { data: matches.filter((row) => row[filter[0]] === filter[1]).slice(start, end + 1), error: null };
      },
    };
    return query;
  };
  try {
    assert.equal((await services.getIncomingRequest(requestId)).id, requestId);
    assert.deepEqual(calls.splice(0), [['rpc', 'get_active_requests_for_me'], ['eq', 'id', requestId], ['single']]);
    assert.equal(await services.getIncomingRequest('invalid'), null);
    assert.deepEqual(calls, []);
    assert.deepEqual(await services.getActiveResponses(), [matches[400]]);
    assert.deepEqual(calls, [['rpc', 'get_active_requests_for_me'], ['eq', 'my_response', 'accepted'], ['range', 0, 199]]);
  } finally { supabase.rpc = original; }
});

test('donor history uses the private RPC and loads all pages', async () => {
  const original = supabase.rpc;
  const ranges = [];
  supabase.rpc = (name) => {
    assert.equal(name, 'get_my_donor_history');
    const query = { order() { return query; }, async range(start, end) {
      ranges.push([start, end]);
      return { data: Array.from({ length: start === 0 ? 200 : 1 }, (_, index) => ({ response_id: start + index })), error: null };
    } };
    return query;
  };
  try {
    assert.equal((await services.getMyDonorHistory()).length, 201);
    assert.deepEqual(ranges, [[0, 199], [200, 399]]);
  } finally { supabase.rpc = original; }
});

test('similar request check is owner, group, city and effective-time scoped', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const { calls } = await queryCalls(() => services.findSimilarRequest(owner, 'O+', '1', now), null);
  for (const filter of [['requester_id', owner], ['blood_group', 'O+'], ['city_id', 1], ['status', 'active']]) {
    assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === filter[0] && call[2] === filter[1]));
  }
  assert.ok(calls.some((call) => call[0] === 'gte' && call[2] === '2026-12-24T00:00:00.000Z'));
  assert.ok(calls.some((call) => call[0] === 'gt' && call[1] === 'expires_at'));
  assert.ok(calls.some((call) => call[0] === 'or' && call[1].includes('needed_by.is.null')));
});

test('fulfilment is scoped to an active, unexpired request owned by the caller', async () => {
  const { calls } = await queryCalls(() => services.fulfillRequest(owner, requestId));
  assert.deepEqual(calls.find((call) => call[0] === 'update'), ['update', { status: 'fulfilled' }]);
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'requester_id' && call[2] === owner));
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'status' && call[2] === 'active'));
  assert.ok(calls.some((call) => call[0] === 'gt' && call[1] === 'expires_at'));
  assert.ok(calls.some((call) => call[0] === 'or' && call[1].includes('needed_by.is.null')));
});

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

test('request history uses a stable cursor when timestamps tie', async () => {
  const cursor = { id: requestId, created_at: '2026-12-01T12:00:00Z' };
  const { calls } = await queryCalls(() => services.getMyRequests(owner, cursor));
  assert.ok(calls.some((call) => call[0] === 'order' && call[1] === 'id' && call[2].ascending === false));
  assert.ok(calls.some((call) => call[0] === 'or' && call[1].includes(`id.lt.${requestId}`)));
  await assert.rejects(() => services.getMyRequests(owner, { ...cursor, id: 'invalid' }), /Invalid request history cursor/);
});

test('detail query requires both request ID and current owner', async () => {
  const { calls } = await queryCalls(() => services.getMyRequest(owner, requestId), null);
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'requester_id' && call[2] === owner));
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'id' && call[2] === requestId));
  const malformed = await queryCalls(() => services.getMyRequest(owner, 'not-a-request'));
  assert.equal(malformed.result, null);
  assert.equal(malformed.calls.length, 0);
});

test('request creation payload preserves optional details and normalizes numeric identifiers', async () => {
  const { requestCreationPayload } = await server.ssrLoadModule('/src/utils/requestCreation.js');
  const form = {
    hospital: ' Test Hospital ', patientReference: ' Private label ', bloodGroup: 'O+', bloodComponent: 'platelets', urgency: 'normal', cityId: '1', units: '1',
    contactPhone: '+923000000000', notes: ' Test directions ', address: ' Test campus ', neededBy: '2027-01-01T12:00:00Z',
    latitude: '24', longitude: '67', pinConfirmed: true,
  };
  const payload = requestCreationPayload(form, requestId, 'verified-token');
  assert.equal(payload.request.units, 1);
  assert.equal(payload.request.cityId, 1);
  assert.equal(payload.request.bloodComponent, 'platelets');
  assert.equal(payload.request.address, ' Test campus ');
  assert.equal(payload.idempotencyKey, requestId);
  assert.equal(payload.turnstileToken, 'verified-token');
});

test('donation confirmation is owner-scoped through the database and validates its outcome', async () => {
  const original = supabase.rpc;
  const calls = [];
  supabase.rpc = (name, args) => {
    calls.push([name, args]);
    const query = { async single() { return { data: { response_id: args.p_response_id, outcome: args.p_outcome }, error: null }; } };
    return query;
  };
  try {
    await assert.rejects(services.confirmDonation('not-a-uuid', 'donated'), /Choose Donated or Did not come/);
    await assert.rejects(services.confirmDonation(requestId, 'accepted'), /Choose Donated or Did not come/);
    assert.equal(calls.length, 0);
    const result = await services.confirmDonation(requestId, 'did_not_come');
    assert.equal(result.outcome, 'did_not_come');
    assert.deepEqual(calls, [['confirm_donation', { p_response_id: requestId, p_outcome: 'did_not_come' }]]);
  } finally { supabase.rpc = original; }
});

test('confirmation status reads are scoped to the caller and validate request IDs', async () => {
  const original = supabase.rpc;
  const calls = [];
  supabase.rpc = (name, args) => {
    calls.push([name, args]);
    return Promise.resolve({ data: [], error: null });
  };
  try {
    assert.deepEqual(await services.getMyRequestDonationStatus('bad'), []);
    assert.deepEqual(await services.getMyRequestDonationStatus(requestId), []);
    assert.deepEqual(await services.getMyDonationConfirmations(), []);
    assert.deepEqual(calls, [
      ['get_my_request_donation_status', { p_request_id: requestId }],
      ['get_my_donation_confirmations', undefined],
    ]);
  } finally { supabase.rpc = original; }
});
