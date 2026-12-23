import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuthDraft } from './authDraft.js';

test('same-account focus and token updates retain a copy of the registration draft', () => {
  const store = createAuthDraft();
  assert.equal(store.transition('first'), false);
  store.write('first', { name: 'Synthetic', phone: '03000000000', consent: true });
  assert.equal(store.transition('first'), true);
  const restored = store.read('first');
  assert.equal(restored.name, 'Synthetic');
  restored.name = 'Changed';
  assert.equal(store.read('first').name, 'Synthetic');
});

test('logout, account change and successful save discard the private draft', () => {
  const store = createAuthDraft();
  store.transition('first');
  store.write('first', { name: 'Synthetic' });
  assert.equal(store.read('other'), null);
  assert.equal(store.transition('other'), false);
  assert.equal(store.read('other'), null);
  store.write('first', { name: 'Stale' });
  assert.equal(store.read('other'), null);
  store.write('other', { name: 'Second' });
  store.clear();
  assert.equal(store.read('other'), null);
  store.write('other', { name: 'Second' });
  store.transition(null);
  store.transition('other');
  assert.equal(store.read('other'), null);
});
