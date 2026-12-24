import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFutureDay } from './donorAvailability.js';

test('pause dates must be real dates after today', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  assert.equal(isFutureDay('2026-12-25', now), true);
  for (const value of ['', null, '2026-12-24', '2026-12-23', '2027-02-30', 'bad']) {
    assert.equal(isFutureDay(value, now), false);
  }
});
