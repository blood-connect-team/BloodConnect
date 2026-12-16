import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSupportedCity } from './cities.js';

const cities = [{ id: 7, name: 'Karachi' }];

test('accepts the supported database ID as a form string or number', () => {
  assert.equal(isSupportedCity('7', cities), true);
  assert.equal(isSupportedCity(7, cities), true);
});

test('rejects stale, missing, free-text and manipulated city selections', () => {
  for (const value of [8, '8', '', null, undefined, 'Other', 'Karachi', '7 OR 1=1', '07']) {
    assert.equal(isSupportedCity(value, cities), false);
  }
  assert.equal(isSupportedCity('7', []), false);
});
