import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMockModeEnabled } from '../lib/dataSource.js';
import { createMockStore } from './mockStore.js';

test('mock mode is only enabled in dev builds with explicit VITE_DATA_SOURCE=mock', () => {
  assert.equal(isMockModeEnabled({ DEV: true, VITE_DATA_SOURCE: 'mock' }), true);
  assert.equal(isMockModeEnabled({ DEV: true, VITE_DATA_SOURCE: 'supabase' }), false);
  assert.equal(isMockModeEnabled({ DEV: true }), false);
  assert.equal(isMockModeEnabled({ DEV: true, PROD: true, VITE_DATA_SOURCE: 'mock' }), false);
  assert.equal(isMockModeEnabled({ DEV: false, PROD: true, VITE_DATA_SOURCE: 'mock' }), false);
});

test('mock store supports donor matching, acceptance contacts, and withdrawal without network', () => {
  const store = createMockStore();
  const donorId = store.getUser().id;
  assert.ok(store.getMyProfile(donorId));
  assert.ok(store.getMyDonor(donorId));

  const matches = store.getMatchingRequests();
  assert.ok(matches.length >= 1);
  const targetId = matches[0].id;
  assert.deepEqual(store.getRequestContacts(targetId), []);

  store.setMyResponse(donorId, targetId, 'accepted');
  const contacts = store.getRequestContacts(targetId);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].party, 'requester');
});

test('mock store supports requester-only flow, empty scenario, and error scenario', () => {
  const store = createMockStore();
  store.setPreset('requester');
  const requesterId = store.getUser().id;
  assert.equal(store.getMyDonor(requesterId), null);

  const created = store.createRequest(requesterId, {
    hospital: 'Mock Hospital',
    bloodGroup: 'A+',
    urgency: 'high',
    cityId: '1',
    units: '1',
    contactPhone: '+923000000002',
    pinConfirmed: false,
  }, '00000000-0000-4000-c047-000000000099');
  assert.ok(store.getMyRequest(requesterId, created.id));
  assert.equal(store.fulfillRequest(requesterId, created.id).status, 'fulfilled');

  store.setScenario('empty');
  assert.deepEqual(store.listCities(), []);
  assert.deepEqual(store.getMyRequests(requesterId), []);

  store.setScenario('error');
  assert.throws(() => store.getMyRequests(requesterId), /Mock error/);
});

test('mock quiet hours persist independently and respect validation/error cases', () => {
  const store = createMockStore();
  const uid = store.getUser().id;
  const before = store.getMyDonor(uid);
  assert.equal(before.quiet_hours_enabled, false);
  store.setQuietHours(uid, { enabled: true, start: '23:00', end: '08:00' });
  const saved = store.getMyDonor(uid);
  assert.equal(saved.quiet_hours_enabled, true);
  assert.equal(saved.quiet_hours_start, '23:00');
  assert.equal(saved.quiet_hours_end, '08:00');
  assert.equal(saved.available, before.available);
  assert.equal(saved.notify_email, before.notify_email);
  assert.throws(() => store.setQuietHours(uid, { enabled: true, start: '23:00', end: '23:00' }), /different/);
  store.setQuietHours(uid, { enabled: false, start: '23:00', end: '08:00' });
  assert.equal(store.getMyDonor(uid).quiet_hours_enabled, false);
  store.setScenario('error');
  assert.throws(() => store.setQuietHours(uid, { enabled: true, start: '23:00', end: '08:00' }), /Mock error/);
  store.setScenario('success');
  store.setPreset('requester');
  assert.throws(() => store.setQuietHours(store.getUser().id, { enabled: true, start: '23:00', end: '08:00' }), /Donor profile not found/);
});
