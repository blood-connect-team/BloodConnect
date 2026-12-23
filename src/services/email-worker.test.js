import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizedServiceRequest, drainEmailQueue } from '../../supabase/functions/_shared/email-worker.js';
import { createEmailStore } from '../../supabase/functions/_shared/email-delivery.js';

test('only the exact server bearer key can invoke the worker', async () => {
  assert.equal(await authorizedServiceRequest('Bearer server-key', 'server-key'), true);
  assert.equal(await authorizedServiceRequest('Bearer user-key', 'server-key'), false);
  assert.equal(await authorizedServiceRequest(null, 'server-key'), false);
  assert.equal(await authorizedServiceRequest('Bearer ', ''), false);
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
