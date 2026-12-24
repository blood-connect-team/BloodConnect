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

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('reload restores fields for the authenticated owner and asks for consent again', () => {
  const storage = memoryStorage();
  const first = createAuthDraft(storage);
  first.transition('first');
  first.write('first', { name: 'Synthetic', blood: 'O+', phone: '03000000000', consent: true });
  const reloaded = createAuthDraft(storage);
  reloaded.transition('first');
  assert.deepEqual(reloaded.read('first'), { name: 'Synthetic', blood: 'O+', phone: '03000000000', consent: false });
  reloaded.clear();
  const afterSave = createAuthDraft(storage);
  afterSave.transition('first');
  assert.equal(afterSave.read('first'), null);
});

test('persisted drafts expire and never cross accounts', () => {
  const storage = memoryStorage();
  const first = createAuthDraft(storage, () => 0);
  first.transition('first');
  first.write('first', { name: 'Synthetic' });
  const other = createAuthDraft(storage, () => 1);
  other.transition('other');
  assert.equal(other.read('other'), null);
  first.write('first', { name: 'Synthetic' });
  const expired = createAuthDraft(storage, () => 86400001);
  expired.transition('first');
  assert.equal(expired.read('first'), null);
});

test('blocked browser storage retains the in-memory fallback', () => {
  const storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
  const first = createAuthDraft(storage);
  first.transition('first');
  first.write('first', { name: 'Synthetic' });
  assert.equal(first.read('first').name, 'Synthetic');
});
