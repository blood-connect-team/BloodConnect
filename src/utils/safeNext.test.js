import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeNext } from './safeNext.js';

test('keeps internal routes, queries and fragments', () => {
  for (const path of ['/', '/dashboard', '/request?group=O%2B#hospital', '/register?next=%2Frequest']) {
    assert.equal(safeNext(path), path);
  }
  assert.equal(safeNext('/dashboard/../request'), '/request');
});

test('malformed or external destinations safely fall back', () => {
  for (const value of [null, undefined, 42, {}, '', 'request', '//example.test', '/\\example.test',
    '\\example.test', 'https://example.test/', 'javascript:void(0)', '/\n/example.test',
    '/\t/example.test', '/request\r', '/request ', '/request\u007f', '/..//example.test']) {
    assert.equal(safeNext(value), '/dashboard', String(value));
  }
});
