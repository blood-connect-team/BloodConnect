import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

let server;
let RequestResult;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  ({ RequestResult } = await server.ssrLoadModule('/src/pages/EmergencyRequest/RequestResult.jsx'));
});

after(async () => { await server?.close(); });

test('request success never renders donor identity fields from a synthetic result', () => {
  const result = {
    id: '00000000-0000-4000-a009-000000000001',
    matching: { status: 'counted', count: 2, name: 'Test Donor', area: 'Test Area', email: 'donor@example.test', phone: '0300 0000000' },
    channels: [{ channel: 'email', sent: 2, donor: { name: 'Test Donor' } }],
  };
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(RequestResult, { result })));
  assert.match(html, /2 matching donors found/);
  assert.match(html, /2 accepted by the provider/);
  assert.match(html, /Track Request/);
  assert.match(html, /Back to Home/);
  assert.match(html, /Never pay or send money for a blood donation/);
  assert.doesNotMatch(html, /Test Donor|Test Area|donor@example\.test|0300 0000000/);
});
