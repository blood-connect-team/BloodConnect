import assert from 'node:assert/strict';
import { test } from 'node:test';
import { friendlyError, unwrap } from './errors.js';

test('required/invalid database fields never expose raw column details', () => {
  for (const code of ['23502', '23514', '22P02']) {
    const message = friendlyError({ code, message: 'SYNTHETIC_SQL_COLUMN_DETAIL' });
    assert.match(message, /check the form/i);
    assert.doesNotMatch(message, /SYNTHETIC_SQL_COLUMN_DETAIL/);
  }
  assert.throws(() => unwrap({ error: { code: '42501' } }), /not allowed/);
});
