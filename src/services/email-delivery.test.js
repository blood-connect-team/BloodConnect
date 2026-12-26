import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliverAlertEmail, renderAlertEmail } from '../../supabase/functions/_shared/email-delivery.js';

const id = '00000000-0000-4000-a000-000000000001';
const event = { type: 'new_request', requestId: id, bloodGroup: 'O+', urgency: 'high', hospital: 'Test Hospital',
  phone: '03000000000', patientReference: 'Private reference' };

test('deletion notices contain no request or deleted account fields', () => {
  for (const type of ['cancelled', 'expired', 'withdrawn']) {
    const message = renderAlertEmail({ ...event, type, deleted: true });
    assert.match(message.text, /account involved in this request was deleted/);
    assert.doesNotMatch(message.text, /O\+|high|Test Hospital|03000000000|Private reference/);
  }
  assert.throws(() => renderAlertEmail({ type: 'accepted', deleted: true }), /Invalid/);
});

test('request updates use generic content without private request fields', () => {
  const message = renderAlertEmail({ ...event, type: 'updated', notes: 'PRIVATE_NOTES' });
  assert.match(message.subject, /accepted blood request was updated/);
  assert.doesNotMatch(message.text, /03000000000|Private reference|PRIVATE_NOTES/);
});

test('renders only approved fields and a fixed app link', () => {
  const message = renderAlertEmail({ ...event, hospital: 'Test Hospital\nInjected header' });
  assert.match(message.text, /O\+/);
  assert.match(message.text, /blood-connect-65z.pages.dev\/dashboard/);
  assert.doesNotMatch(message.text, /03000000000|Private reference/);
  assert.throws(() => renderAlertEmail({ ...event, type: 'unknown' }), /Invalid/);
});

test('only sends after reservation and records provider acceptance without personal data', async () => {
  const outcomes = [];
  const store = { reserve: async () => ({ token: 'lease', address: 'donor@example.test', event }),
    finish: async (...args) => outcomes.push(args) };
  const send = async (message) => { assert.equal(message.to, 'donor@example.test'); assert.equal(message.idempotencyKey, id); return { accepted: true }; };
  assert.deepEqual(await deliverAlertEmail({ eventId: id, store, send }), { status: 'accepted' });
  assert.deepEqual(outcomes[0][2], { status: 'accepted', reason: 'provider_accepted', retryable: false });
  store.reserve = async () => null;
  assert.deepEqual(await deliverAlertEmail({ eventId: id, store, send: () => assert.fail() }), { status: 'skipped' });
});

test('ambiguous delivery is not automatically retried', async () => {
  let outcome;
  const store = { reserve: async () => ({ token: 'lease', address: 'donor@example.test', event }),
    finish: async (eventId, token, result) => { outcome = result; } };
  assert.deepEqual(await deliverAlertEmail({ eventId: id, store, send: async () => { throw new Error('private'); } }), { status: 'failed' });
  assert.deepEqual(outcome, { status: 'failed', reason: 'delivery_unknown', retryable: false });
});

test('includes one-click unsubscribe link when reservation provides a valid token', async () => {
  const unsubId = '00000000-0000-4000-a000-000000000099';
  let sentText = '';
  const store = {
    reserve: async () => ({ token: 'lease', address: 'donor@example.test', unsubscribeToken: unsubId, event }),
    finish: async () => {},
  };
  const send = async (message) => { sentText = message.text; return { accepted: true }; };
  assert.deepEqual(await deliverAlertEmail({ eventId: id, store, send }), { status: 'accepted' });
  assert.match(sentText, new RegExp(`https://blood-connect-65z\\.pages\\.dev/unsubscribe\\?token=${unsubId}`));
});
