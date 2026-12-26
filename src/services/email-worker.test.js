import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizedServiceRequest, authorizedWakeup, drainEmailQueue, gatewayJwtForSetup, runPushChannel } from '../../supabase/functions/_shared/email-worker.js';
import { createEmailStore } from '../../supabase/functions/_shared/email-delivery.js';

test('push outage preserves independent email attempts and safe channel outcomes', async () => {
  const push = await runPushChannel(async () => { throw new Error('PRIVATE_DEVICE_ENDPOINT'); });
  assert.deepEqual(push, { status: 'worker_failed' });
  const outcomes = [];
  let attempts = 0;
  const eventId = '00000000-0000-4000-a031-000000000001';
  const store = {
    list: async () => [eventId],
    reserve: async () => ({ token: 'synthetic-lease', address: 'donor@example.test',
      event: { type: 'new_request', requestId: eventId, bloodGroup: 'O+', urgency: 'high', hospital: 'Synthetic Hospital' } }),
    finish: async (id, token, outcome) => outcomes.push(outcome),
  };
  const email = await drainEmailQueue(store, async () => { attempts++; return { accepted: true }; });
  assert.equal(attempts, 1);
  assert.deepEqual(email, { accepted: 1, failed: 0, skipped: 0 });
  assert.equal(outcomes[0].reason, 'provider_accepted');
  assert.doesNotMatch(JSON.stringify({ ...email, push }), /PRIVATE_DEVICE_ENDPOINT|donor@example.test/);
});

test('successful push result is preserved independently of email setup', async () => {
  assert.deepEqual(await runPushChannel(async () => ({ accepted: 2, failed: 1 })), { accepted: 2, failed: 1 });
});

test('only the exact server bearer key can invoke the worker', async () => {
  assert.equal(await authorizedServiceRequest('Bearer server-key', 'server-key'), true);
  assert.equal(await authorizedServiceRequest('Bearer user-key', 'server-key'), false);
  assert.equal(await authorizedServiceRequest(null, 'server-key'), false);
  assert.equal(await authorizedServiceRequest('Bearer ', ''), false);
  assert.equal(await authorizedServiceRequest('Bearer public-jwt', 'sb_secret_synthetic', 'sb_secret_synthetic'), true);
  assert.equal(await authorizedServiceRequest('Bearer public-jwt', 'sb_secret_synthetic', 'sb_secret_wrong'), false);
  assert.equal(await authorizedServiceRequest('Bearer public-jwt', 'sb_secret_synthetic', 'sb_publishable_synthetic'), false);
});

test('gateway setup handles modern runtime keys without using them as JWTs', () => {
  const jwt = 'eyJ0ZXN0.eyJ0ZXN0.c2ln';
  assert.equal(gatewayJwtForSetup(jwt), jwt);
  assert.equal(gatewayJwtForSetup('sb_publishable_synthetic'), null);
  assert.equal(gatewayJwtForSetup('sb_publishable_synthetic', jwt), jwt);
  assert.equal(gatewayJwtForSetup(jwt, 'sb_secret_synthetic'), null);
  assert.equal(gatewayJwtForSetup(jwt, {}), null);
});

test('scheduled wakeups require a fresh, valid signature', async () => {
  const token = '11'.repeat(32);
  const signature = '8e62190c4be5b93699b713eeb8c604d359b28c21f9966e602d9c95038c772c93';
  assert.equal(await authorizedWakeup('1700000000', signature, token, 1700000000000), true);
  assert.equal(await authorizedWakeup('1700000000', signature, token, 1700000061000), false);
  assert.equal(await authorizedWakeup('1700000000', '00'.repeat(32), token, 1700000000000), false);
  assert.equal(await authorizedWakeup('1700000000', signature, '', 1700000000000), false);
});

test('queue adapter uses private RPCs and records the provider outcome', async () => {
  const calls = [];
  const store = createEmailStore({ rpc: async (name, args) => {
    calls.push([name, args]);
    return { data: name === 'list_blood_email_work' ? [] : true };
  } });
  await store.queueNewRequest('request', 'donor');
  await store.finish('event', 'token', { status: 'accepted', reason: 'provider_accepted', retryable: false });
  assert.deepEqual(await drainEmailQueue(store, () => assert.fail(), 100), { accepted: 0, failed: 0, skipped: 0 });
  assert.deepEqual(calls.map(([name]) => name), ['queue_new_request_email', 'finish_blood_email', 'list_blood_email_work']);
  assert.equal(calls[2][1].p_limit, 10);
});
