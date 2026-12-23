import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeEmail } from './email.js';

test('normalizes whitespace and case without changing dots or plus tags', () => {
  assert.equal(normalizeEmail('  Test.User+Tag@Example.Test  '), 'test.user+tag@example.test');
  for (const input of ['', '   ', null, undefined]) {
    assert.equal(normalizeEmail(input), '');
  }
});
