import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importRoute, isRouteChunkFailure } from './routeImport.js';

function browser() {
  const values = new Map();
  let reloads = 0;
  return {
    navigator: { onLine: true },
    sessionStorage: { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) },
    location: { reload: () => reloads++ },
    reloads: () => reloads,
  };
}

test('stale request chunks reload once and retain the current URL', async () => {
  const tab = browser();
  const failure = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
  await assert.rejects(importRoute(failure, 'EmergencyRequest', tab));
  await assert.rejects(importRoute(failure, 'EmergencyRequest', tab));
  assert.equal(tab.reloads(), 1);
  await assert.rejects(importRoute(failure, 'RequestDetail', tab));
  assert.equal(tab.reloads(), 2);
});

test('normal errors, offline failures and unavailable storage use manual recovery', async () => {
  const tab = browser();
  await assert.rejects(importRoute(() => Promise.reject(new Error('Render failed')), 'RequestDetail', tab));
  tab.navigator.onLine = false;
  await assert.rejects(importRoute(() => Promise.reject(new Error('Importing a module script failed')), 'RequestDetail', tab));
  tab.navigator.onLine = true;
  tab.sessionStorage = { getItem() { throw new Error('Storage unavailable'); } };
  await assert.rejects(importRoute(() => Promise.reject(new Error('Loading chunk 12 failed')), 'RequestDetail', tab));
  assert.equal(tab.reloads(), 0);
  assert.equal(isRouteChunkFailure(new Error('Failed to fetch')), false);
  assert.equal(await importRoute(() => Promise.resolve('loaded'), 'RequestDetail', tab), 'loaded');
});
