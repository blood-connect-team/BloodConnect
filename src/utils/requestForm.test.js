import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hospitalDirectionsLink, hospitalMapLink, isRequestId, validateRequest } from './requestForm.js';

const now = Date.parse('2026-12-17T10:00:00Z');
const cities = [{ id: 1, name: 'Karachi' }];
const valid = {
  hospital: 'Test Hospital', patientReference: '', bloodGroup: 'O+', cityId: '1', urgency: 'normal',
  units: '1', contactPhone: '0300 0000000', notes: '', address: '', neededBy: '', latitude: '', longitude: '', pinConfirmed: false,
};

test('valid request does not require donor registration or optional fields', () => {
  assert.deepEqual(validateRequest(valid, cities, now), {});
  for (const urgency of ['critical', 'high', 'normal']) assert.deepEqual(validateRequest({ ...valid, urgency }, cities, now), {});
});

test('urgency and blood group must be explicitly chosen and city must be supported', () => {
  for (const urgency of ['', 'medium', 'unknown']) assert.ok(validateRequest({ ...valid, urgency }, cities, now).urgency);
  assert.ok(validateRequest({ ...valid, bloodGroup: '' }, cities, now).bloodGroup);
  assert.ok(validateRequest({ ...valid, cityId: '4' }, cities, now).cityId);
});

test('required values and optional field limits match the storage contract', () => {
  for (const units of ['0', '11', '1.5', 'invalid']) assert.ok(validateRequest({ ...valid, units }, cities, now).units);
  for (const hospital of ['  ', 'a', 'a'.repeat(121)]) assert.ok(validateRequest({ ...valid, hospital }, cities, now).hospital);
  assert.ok(validateRequest({ ...valid, contactPhone: 'bad' }, cities, now).contactPhone);
  for (const [field, limit] of [['notes', 500], ['address', 250], ['patientReference', 60]]) {
    assert.equal(validateRequest({ ...valid, [field]: 'a'.repeat(limit) }, cities, now)[field], undefined);
    assert.ok(validateRequest({ ...valid, [field]: 'a'.repeat(limit + 1) }, cities, now)[field]);
  }
});

test('optional deadline must be a valid strictly future time', () => {
  for (const neededBy of ['invalid', '2026-12-17T09:59:59Z', '2026-12-17T10:00:00Z']) assert.ok(validateRequest({ ...valid, neededBy }, cities, now).neededBy);
  assert.equal(validateRequest({ ...valid, neededBy: '2026-12-17T10:01:00Z' }, cities, now).neededBy, undefined);
});

test('hospital coordinates require a valid pair and fresh confirmation', () => {
  assert.ok(validateRequest({ ...valid, latitude: '24' }, cities, now).longitude);
  assert.ok(validateRequest({ ...valid, latitude: '91', longitude: '67', pinConfirmed: true }, cities, now).latitude);
  assert.ok(validateRequest({ ...valid, latitude: '24', longitude: '181', pinConfirmed: true }, cities, now).longitude);
  assert.ok(validateRequest({ ...valid, latitude: '24', longitude: '67' }, cities, now).pinConfirmed);
  assert.ok(validateRequest({ ...valid, pinConfirmed: true }, cities, now).pinConfirmed);
  assert.deepEqual(validateRequest({ ...valid, latitude: '24', longitude: '67', pinConfirmed: true }, cities, now), {});
});

test('map links encode coordinates and reject missing or invalid destinations', () => {
  assert.equal(hospitalMapLink('24', '67'), 'https://www.google.com/maps/search/?api=1&query=24%2C67');
  assert.ok(hospitalMapLink(0, 0));
  for (const latitude of ['', ' ', null, undefined, 'NaN', 'Infinity', '91', 'invalid']) assert.equal(hospitalMapLink(latitude, '67'), null);
  assert.equal(hospitalMapLink('24', '-181'), null);
});

test('directions prefer a confirmed pin and fall back to a clearly identifiable hospital', () => {
  const destination = { confirmed: true, latitude: 24, longitude: 67, hospital: 'Test Hospital', city: 'Karachi' };
  assert.equal(hospitalDirectionsLink(destination), 'https://www.google.com/maps/dir/?api=1&destination=24%2C67');
  assert.equal(hospitalDirectionsLink({ ...destination, latitude: 91 }),
    'https://www.google.com/maps/dir/?api=1&destination=Test%20Hospital%2C%20Karachi');
  assert.equal(hospitalDirectionsLink({ ...destination, confirmed: false, address: 'Main Road' }),
    'https://www.google.com/maps/dir/?api=1&destination=Test%20Hospital%2C%20Main%20Road%2C%20Karachi');
  assert.equal(hospitalDirectionsLink({ hospital: '', city: 'Karachi' }), null);
});

test('malformed detail URLs are rejected before a database query', () => {
  assert.equal(isRequestId('00000000-0000-4000-a025-000000000001'), true);
  for (const value of ['', null, 'other-user', '../request', '123']) assert.equal(isRequestId(value), false);
});
