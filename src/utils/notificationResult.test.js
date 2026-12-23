import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notificationSummary } from './notificationResult.js';

const matching = { status: 'counted', count: 3 };

test('reports provider outcomes without claiming delivery', () => {
  assert.deepEqual(notificationSummary({ matching, channels: [{ channel: 'email', sent: 3 }] }), [
    '3 matching donors found.', 'Email: 3 accepted by the provider.',
  ]);
  assert.deepEqual(notificationSummary({ matching, channels: [{ channel: 'email', sent: 2, failed: 1 }] }), [
    '3 matching donors found.', 'Email: 2 accepted by the provider, 1 failed.',
  ]);
  assert.deepEqual(notificationSummary({ matching, channels: [{ channel: 'email', failed: 3 }] }), [
    '3 matching donors found.', 'Email: 3 failed.',
  ]);
});

test('handles zero matches, matching failure and unavailable providers separately', () => {
  assert.match(notificationSummary({ matching: { status: 'counted', count: 0 } })[0], /No matching donors/);
  assert.match(notificationSummary({ matching: { status: 'failed' } })[0], /saved.*could not be checked/);
  assert.match(notificationSummary({ matching })[1], /not available/);
  assert.match(notificationSummary({ matching, channels: [{ channel: 'email', skipped: 3 }] })[1], /3 skipped/);
  assert.match(notificationSummary({ matching, channels: [{ channel: 'in-app', queued: 3 }] })[1], /3 queued/);
});

test('never renders donor identity fields from a result', () => {
  const output = notificationSummary({ matching: { ...matching, name: 'Private name' }, channels: [{ channel: 'email', failed: 1, phone: 'private' }] }).join(' ');
  assert.doesNotMatch(output, /Private name|private/);
});
