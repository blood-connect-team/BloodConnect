import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';
import { matchRoutes } from 'react-router-dom';

let server;
let routes;

before(async () => {
  // Load the same JSX route tree as the app without creating a browser or mounting Auth.
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  ({ routes } = await server.ssrLoadModule('/src/app/router/routes.jsx'));
});

after(async () => {
  await server?.close();
});

for (const path of ['/notifications', '/confirmation', '/admin']) {
  test(`retired sample page ${path} is not routable`, () => {
    assert.equal(matchRoutes(routes, path), null);
  });
}

for (const path of ['/', '/login', '/register', '/request', '/dashboard']) {
  test(`working route ${path} still resolves`, () => {
    assert.ok(matchRoutes(routes, path)?.at(-1).route.element);
  });
}

test('profile, request and dashboard routes retain their existing guards', () => {
  const registration = matchRoutes(routes, '/register');
  const request = matchRoutes(routes, '/request');
  const dashboard = matchRoutes(routes, '/dashboard');
  assert.equal(registration.at(-2).route.element.type.name, 'ProtectedRoute');
  assert.equal(registration.at(-2).route.element.props.requireProfile, false);
  assert.equal(request.at(-2).route.element.type.name, 'ProtectedRoute');
  assert.equal(dashboard[0].route.element.type.name, 'ProtectedRoute');
});
