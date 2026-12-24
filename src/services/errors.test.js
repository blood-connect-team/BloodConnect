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

test('duplicate phone errors are helpful without exposing database details', () => {
  const message = friendlyError({ code: '23505', message: 'duplicate key violates unique constraint "profiles_phone_unique"' });
  assert.match(message, /phone number.*already linked/i);
  assert.doesNotMatch(message, /profiles_phone_unique/);
  assert.match(friendlyError({ code: '23505', message: 'private constraint' }), /already in use/);
});
