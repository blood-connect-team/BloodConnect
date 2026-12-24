import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialDispatchState, nextDispatchStep, recordDispatchResult } from '../../supabase/functions/_shared/dispatch-engine.js';

const now = Date.parse('2026-12-23T10:00:00Z');
const request = { id: 'request', ownerId: 'owner', cityId: 1, bloodGroup: 'O+', supportedCity: true, locationConfirmed: true,
  status: 'active', expiresAt: now + 3600000, units: 3 };
const donor = (id, distanceKm, history, lastDonation) => ({ id, distanceKm, history, lastDonation,
  cityId: 1, bloodGroup: 'O+', available: true, contactable: true });
const plan = (donors, state = initialDispatchState(), time = now, activeAcceptances = 0, overrides = {}) =>
  nextDispatchStep({ request: { ...request, ...overrides }, donors, state, now: time, activeAcceptances });

test('uses area before history, oldest dates first, and stable ID ties', () => {
  const donors = [donor('near-recent', 1, 'previous', '2026-11-01'), donor('older', 2, 'previous', '2025-01-01'),
    donor('outer-fresh', 6, 'never'), donor('fresh-b', 5, 'never'), donor('fresh-a', 4, 'never'), donor('unknown', 3, 'unknown')];
  let state = initialDispatchState();
  const sent = [];
  for (let i = 0; i < 6; i++) {
    let step = plan(donors, state, now + i * 60000);
    if (step.type === 'wait') step = plan(donors, step.state, step.until);
    assert.equal(step.type, 'send');
    sent.push(step.donorId);
    state = recordDispatchResult(step.state, step.donorId, 'accepted', now + i * 60000);
  }
  assert.deepEqual(sent, ['fresh-a', 'fresh-b', 'older', 'near-recent', 'unknown', 'outer-fresh']);
});

test('waits from first provider acceptance; empty or failed groups do not wait', () => {
  const donors = [donor('a', 5, 'never'), donor('b', 10, 'previous', '2025-01-01')];
  const first = plan(donors);
  const accepted = recordDispatchResult(first.state, 'a', 'accepted', now);
  assert.equal(plan(donors, accepted, now + 59999).type, 'wait');
  assert.equal(plan(donors, accepted, now + 60000).donorId, 'b');
  const failed = recordDispatchResult(first.state, 'a', 'failed', now);
  assert.equal(plan(donors, failed).donorId, 'b');
  assert.equal(recordDispatchResult(accepted, 'a', 'accepted', now + 1000), accepted);
});

test('pauses at target and resumes without resending after withdrawal', () => {
  const donors = [donor('a', 1, 'never'), donor('b', 2, 'never')];
  const first = plan(donors);
  const state = recordDispatchResult(first.state, 'a', 'accepted', now);
  assert.equal(plan(donors, state, now, 3).type, 'paused');
  assert.equal(plan(donors, state, now, 2).donorId, 'b');
  assert.equal(plan(donors, state, now, 3, { status: 'cancelled' }).type, 'stopped');
  assert.equal(plan(donors, state, request.expiresAt, 0).type, 'stopped');
});

test('filters current eligibility, uses Karachi fallback for unknown distance and history last', () => {
  const donors = [{ ...donor('wrong', 1, 'never'), bloodGroup: 'A+' },
    { ...donor('other-city', 1, 'never'), cityId: 2 }, { ...donor('owner', 1, 'never') },
    { ...donor('paused', 1, 'never'), available: false }, { ...donor('no-consent', 1, 'never'), contactable: false },
    donor('outside-20', 20.01, 'never'), donor('no-location', null, 'previous', 'invalid')];
  const step = plan(donors);
  assert.equal(step.donorId, 'outside-20');
  const state = recordDispatchResult(step.state, step.donorId, 'accepted', now);
  const waiting = plan(donors, state);
  assert.equal(waiting.type, 'wait');
  assert.equal(plan(donors, waiting.state, waiting.until).donorId, 'no-location');
  assert.equal(plan(donors, initialDispatchState(), now, 0, { supportedCity: false }).type, 'stopped');
  assert.equal(plan(donors, initialDispatchState(), now, 0, { locationConfirmed: false }).type, 'blocked');
});

test('withdrawal resume and donor edits never duplicate a new-request alert', () => {
  const donors = [donor('a', 4, 'never'), donor('b', 9, 'previous', '2025-01-01')];
  const step1 = plan(donors);
  assert.equal(step1.donorId, 'a');
  const afterSend = recordDispatchResult(step1.state, 'a', 'accepted', now);
  // Target reached (units: 1 -> 1 active acceptance): paused.
  assert.equal(plan(donors, afterSend, now + 61000, 1, { units: 1 }).type, 'paused');
  // Donor 'a' withdraws -> activeAcceptances drops to 0, donor 'b' is contacted, 'a' is never re-sent even if history changes.
  const editedDonors = [{ ...donors[0], history: 'previous', lastDonation: '2024-01-01' }, donors[1]];
  const step2 = plan(editedDonors, afterSend, now + 61000, 0, { units: 1 });
  assert.equal(step2.type, 'send');
  assert.equal(step2.donorId, 'b');
});
