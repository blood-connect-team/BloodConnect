import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let CitySelect;
let listCities;
let supabase;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  ({ CitySelect } = await server.ssrLoadModule('/src/components/forms/CitySelect.jsx'));
  ({ listCities } = await server.ssrLoadModule('/src/services/requests.js'));
  ({ supabase } = await server.ssrLoadModule('/src/lib/supabase.js'));
});

after(async () => { await server?.close(); });

test('shared city selector handles loading, error, empty and supported options', () => {
  const props = { id: 'test-city', value: '', cities: [], onChange: () => {}, onRetry: () => {} };
  assert.match(renderToStaticMarkup(createElement(CitySelect, { ...props, loading: true })), /Loading cities/);
  const failed = renderToStaticMarkup(createElement(CitySelect, { ...props, loadError: 'Test connection failed' }));
  assert.match(failed, /Retry cities/);
  assert.match(failed, /role="alert"/);
  assert.match(renderToStaticMarkup(createElement(CitySelect, props)), /No supported cities available/);
  const ready = renderToStaticMarkup(createElement(CitySelect, { ...props, cities: [{ id: 7, name: 'Karachi' }], value: '7' }));
  assert.match(ready, /value="7" selected="">Karachi/);
  assert.doesNotMatch(ready, /disabled=""[^>]*>Karachi/);
});

test('legacy city is not silently reassigned or presented as a supported option', () => {
  const html = renderToStaticMarkup(createElement(CitySelect, {
    id: 'test-city', value: '8', cities: [{ id: 7, name: 'Karachi' }], onChange: () => {},
  }));
  assert.match(html, /value=""[^>]*selected=""/);
  assert.doesNotMatch(html, /value="7" selected/);
  assert.match(html, /Your previous city is not supported/);
});


test('shared city service explicitly filters active records before returning options', async () => {
  const originalFrom = supabase.from;
  const calls = [];
  const query = {
    select: (columns) => { calls.push(['select', columns]); return query; },
    eq: (column, value) => { calls.push(['eq', column, value]); return query; },
    order: async () => ({ data: [{ id: 7, name: 'Karachi' }], error: null }),
  };
  supabase.from = (table) => { calls.push(['from', table]); return query; };
  try {
    assert.deepEqual(await listCities(), [{ id: 7, name: 'Karachi' }]);
    assert.ok(calls.some(([kind, column, value]) => kind === 'eq' && column === 'is_active' && value === true));
    assert.deepEqual(calls[0], ['from', 'cities']);
  } finally {
    supabase.from = originalFrom;
  }
});

