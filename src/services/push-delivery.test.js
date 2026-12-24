import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drainPushQueue } from '../../supabase/functions/_shared/push-delivery.js';

test('push worker records acceptance and removes expired subscriptions', async () => {
  const calls = [];
  const client = { rpc: async (name, args) => {
    calls.push([name, args]);
    const data = name === 'list_blood_push_work' ? ['one', 'two']
      : name === 'claim_blood_push' ? { token: 'lease', endpoint: args.p_id, keys: {}, eventId: 'event' } : true;
    return { data };
  } };
  const counts = await drainPushQueue(client, async ({ endpoint }, payload) => {
    assert.deepEqual(JSON.parse(payload), { id: 'event' });
    if (endpoint === 'two') throw { statusCode: 410 };
  });
  assert.deepEqual(counts, { accepted: 1, failed: 1 });
  assert.deepEqual(calls.filter(([name]) => name === 'finish_blood_push').map(([, args]) => [args.p_accepted, args.p_gone]),
    [[true, false], [false, true]]);
});
