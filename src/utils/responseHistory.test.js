import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatHistoryDate, summarizeResponseHistory } from './responseHistory.js';

const activeAccepted = {
  response_id: 'resp-1',
  request_id: 'req-1',
  responded_at: '2026-06-15T12:00:00.000Z',
  response_status: 'accepted',
  request_status: 'active',
  hospital_name: 'Synthetic Hospital',
  city: 'Karachi',
  blood_group: 'O+',
};

test('active accepted response shows summary safely and may link to dashboard contacts', () => {
  const row = summarizeResponseHistory(activeAccepted);
  assert.equal(row.removed, false);
  assert.equal(row.hospital, 'Synthetic Hospital');
  assert.equal(row.city, 'Karachi');
  assert.equal(row.bloodGroup, 'O+');
  assert.equal(row.responseStatus, 'Accepted');
  assert.equal(row.requestStatus, 'Active');
  assert.equal(row.canOpenDashboard, true);
  assert.match(row.date, /2026/);
});

test('withdrawn, final and expired responses never expose a dashboard contact link', () => {
  for (const item of [
    { ...activeAccepted, response_status: 'withdrawn', request_status: 'active' },
    { ...activeAccepted, request_status: 'fulfilled' },
    { ...activeAccepted, request_status: 'cancelled' },
    { ...activeAccepted, request_status: 'expired' },
    { ...activeAccepted, response_status: 'donated' },
  ]) {
    const row = summarizeResponseHistory(item);
    assert.equal(row.canOpenDashboard, false, JSON.stringify(item));
    assert.equal(row.removed, false);
    assert.equal(row.hospital, 'Synthetic Hospital');
  }
});

test('removed requests ignore any stale details and use the Request removed fallback', () => {
  const row = summarizeResponseHistory({
    ...activeAccepted,
    request_id: null,
    request_status: 'removed',
    hospital_name: 'Should not be shown',
    city: 'Should not be shown',
    blood_group: 'A+',
  });
  assert.equal(row.removed, true);
  assert.equal(row.hospital, 'Request removed');
  assert.equal(row.city, 'No longer available');
  assert.equal(row.bloodGroup, 'No longer available');
  assert.equal(row.requestStatus, 'Removed');
  assert.equal(row.responseStatus, 'Accepted');
  assert.equal(row.canOpenDashboard, false);
});

test('missing or malformed dates and unknown statuses stay readable', () => {
  assert.equal(formatHistoryDate(null), 'Date unavailable');
  assert.equal(formatHistoryDate('not-a-date'), 'Date unavailable');
  const row = summarizeResponseHistory({ ...activeAccepted, responded_at: null, response_status: 'other', request_status: 'other' });
  assert.equal(row.date, 'Date unavailable');
  assert.equal(row.responseStatus, 'Unknown');
  assert.equal(row.requestStatus, 'Unknown');
});
