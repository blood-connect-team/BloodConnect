import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_QUIET_HOURS_END,
  DEFAULT_QUIET_HOURS_START,
  isInQuietHours,
  isValidUnsubscribeToken,
  normalizeTimeHHMM,
  validateQuietHours,
} from './alertPreferences.js';

test('normalizes database time strings to HH:MM', () => {
  assert.equal(normalizeTimeHHMM('22:00:00'), '22:00');
  assert.equal(normalizeTimeHHMM('07:30'), '07:30');
  assert.equal(normalizeTimeHHMM('bad', '22:00'), '22:00');
});

test('validates quiet hours only when enabled and rejects equal start/end', () => {
  assert.equal(validateQuietHours({ enabled: false, start: '22:00', end: '22:00' }), null);
  assert.equal(validateQuietHours({ enabled: true, start: '22:00', end: '07:00' }), null);
  assert.match(validateQuietHours({ enabled: true, start: '22:00', end: '22:00' }), /different/);
  assert.match(validateQuietHours({ enabled: true, start: 'bad', end: '07:00' }), /valid/);
});

test('evaluates overnight and same-day quiet hours in Asia/Karachi', () => {
  const overnight = { enabled: true, start: DEFAULT_QUIET_HOURS_START, end: DEFAULT_QUIET_HOURS_END };
  assert.equal(isInQuietHours({ ...overnight, enabled: false }, new Date('2026-12-25T23:00:00+05:00')), false);
  assert.equal(isInQuietHours(overnight, new Date('2026-12-25T22:00:00+05:00')), true);
  assert.equal(isInQuietHours(overnight, new Date('2026-12-26T06:59:00+05:00')), true);
  assert.equal(isInQuietHours(overnight, new Date('2026-12-26T07:00:00+05:00')), false);
  assert.equal(isInQuietHours(overnight, new Date('2026-12-25T21:59:00+05:00')), false);

  const sameDay = { enabled: true, start: '09:00', end: '17:00' };
  assert.equal(isInQuietHours(sameDay, new Date('2026-12-25T12:00:00+05:00')), true);
  assert.equal(isInQuietHours(sameDay, new Date('2026-12-25T17:00:00+05:00')), false);
});

test('validates unsubscribe token format', () => {
  assert.equal(isValidUnsubscribeToken('00000000-0000-4000-a035-000000000001'), true);
  assert.equal(isValidUnsubscribeToken('tampered-token'), false);
  assert.equal(isValidUnsubscribeToken(''), false);
});
