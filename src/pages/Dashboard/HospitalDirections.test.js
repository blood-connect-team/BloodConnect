import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let HospitalDirections;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  ({ HospitalDirections } = await server.ssrLoadModule('/src/pages/Dashboard/HospitalDirections.jsx'));
});

after(async () => { await server?.close(); });

test('confirmed directions include only the hospital destination', () => {
  const request = {
    hospital_name: 'Test Hospital', city: 'Karachi', hospital_latitude: 24.9,
    hospital_longitude: 67.1, hospital_pin_confirmed: true, patient_reference: 'Private label',
  };
  const html = renderToStaticMarkup(createElement(HospitalDirections, { request }));
  assert.match(html, /destination=24.9%2C67.1/);
  assert.doesNotMatch(html, /Private label/);
});

test('missing or invalid pins show a location-check fallback', () => {
  const request = { hospital_name: 'Test Hospital', city: 'Karachi', hospital_pin_confirmed: true, hospital_latitude: 91 };
  const html = renderToStaticMarkup(createElement(HospitalDirections, { request }));
  assert.match(html, /No confirmed map pin/);
  assert.match(html, /destination=Test%20Hospital%2C%20Karachi/);
});
