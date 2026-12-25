import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contactTarget } from './contactTarget.js';

test('counts only accepted donor contacts against the requested target', () => {
  assert.deepEqual(contactTarget([], 3), { accepted: 0, units: 3 });
  assert.deepEqual(contactTarget([{ party: 'donor' }, { party: 'requester' }, { party: 'donor' }], 2), { accepted: 2, units: 2 });
  assert.equal(contactTarget(null, 3), null);
  for (const units of [undefined, 0, -1, 1.5, '3']) assert.equal(contactTarget([], units), null);
});
