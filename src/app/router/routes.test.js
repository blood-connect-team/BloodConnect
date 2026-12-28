import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import { PassThrough } from 'node:stream';
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router-dom';

let server;
let routes;
let AuthContext;

before(async () => {
  // Load the same JSX route tree as the app without creating a browser or mounting Auth.
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  ({ routes } = await server.ssrLoadModule('/src/app/router/routes.jsx'));
  ({ AuthContext } = await server.ssrLoadModule('/src/app/providers/auth-context.js'));
});

after(async () => {
  await server?.close();
});

for (const path of ['/notifications', '/confirmation']) {
  test(`retired sample page ${path} resolves to the friendly 404`, () => {
    assert.equal(matchRoutes(routes, path).at(-1).route.element.type.name, 'NotFound');
  });
}

for (const path of ['/', '/login', '/privacy', '/terms', '/register', '/request', '/dashboard', '/dashboard/history', '/dashboard/requests', '/dashboard/requests/00000000-0000-4000-b025-000000000001']) {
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
  assert.equal(matchRoutes(routes, '/dashboard/history')[0].route.element.type.name, 'ProtectedRoute');
  assert.equal(matchRoutes(routes, '/dashboard/requests')[0].route.element.type.name, 'ProtectedRoute');
  assert.equal(matchRoutes(routes, '/dashboard/requests/00000000-0000-4000-b025-000000000001')[0].route.element.type.name, 'ProtectedRoute');
});

test('legacy dashboard and history routes redirect to consolidated screens', () => {
  const dashboard = matchRoutes(routes, '/dashboard').at(-1).route.element;
  const history = matchRoutes(routes, '/dashboard/history').at(-1).route.element;
  assert.equal(dashboard.props.to, '/home');
  assert.equal(history.props.to, '/dashboard/requests?tab=responses');
  assert.equal(dashboard.props.replace, true);
  assert.equal(history.props.replace, true);
});

test('admin route requires both authentication and the app role guard', () => {
  const matched = matchRoutes(routes, '/admin');
  assert.ok(matched.some(({ route }) => route.element?.type.name === 'ProtectedRoute'));
  assert.ok(matched.some(({ route }) => route.element?.type.name === 'AdminRoute'));
});

test('urgency badge renders known values and hides unknown values', async () => {
  const { UrgencyBadge } = await server.ssrLoadModule('/src/components/common/UrgencyBadge.jsx');
  assert.match(renderToStaticMarkup(createElement(UrgencyBadge, { urgency: 'critical' })), /critical/);
  assert.equal(renderToStaticMarkup(createElement(UrgencyBadge, { urgency: 'unknown' })), '');
});

function renderRouter(router, auth = { user: null, profile: null, donor: null, loading: false }) {
  return renderToStaticMarkup(
    createElement(AuthContext.Provider, { value: auth }, createElement(RouterProvider, { router })),
  );
}

function renderRouterReady(router, auth) {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    let html = '';
    output.on('data', (chunk) => { html += chunk; });
    output.on('end', () => resolve(html));
    output.on('error', reject);
    const stream = renderToPipeableStream(
      createElement(AuthContext.Provider, { value: auth }, createElement(RouterProvider, { router })),
      { onAllReady() { stream.pipe(output); }, onError: reject },
    );
  });
}

test('donor profile shows the saved pause date and self-reported history', async () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/register'] });
  try {
    const html = await renderRouterReady(router, {
      user: { id: 'test-donor' },
      profile: { full_name: 'Test Donor', phone: '+923000000000' },
      donor: { profile_id: 'test-donor', blood_group: 'O+', available: true, available_from: '2099-01-01',
        never_donated: false, last_donation_date: '2020-01-01' },
      loading: false,
    });
    assert.match(html, /Pause new requests until/);
    assert.match(html, /value="2099-01-01"/);
    assert.match(html, /value="2020-01-01"/);
  } finally { router.dispose(); }
});

test('privacy draft explains push choice and keeps unfinished features clear', async () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/privacy'] });
  try {
    const html = await renderRouterReady(router, { user: null, profile: null, donor: null, loading: false });
    assert.match(html, /Draft · Pending review/);
    assert.match(html, /disable push in the app/);
    assert.match(html, /Automatic WhatsApp alerts are planned/);
    assert.match(html, /public privacy contact will be added/);
  } finally { router.dispose(); }
});

test('requester without a donor profile reaches the request form with no urgency preselected', async () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/request'] });
  try {
    const html = await renderRouterReady(router, { user: { id: 'test-requester', email: 'requester@example.test' }, profile: { full_name: 'Test Requester', phone: '+923000000000' }, donor: null, loading: false });
    const radios = html.match(/<input[^>]+type="radio"[^>]*>/g) || [];
    assert.equal(radios.length, 11);
    assert.equal(radios.filter((radio) => radio.includes('name="urgency"')).length, 3);
    assert.equal(radios.filter((radio) => radio.includes('name="bloodGroup"')).length, 8);
    assert.ok(radios.every((radio) => !radio.includes('checked')));
    assert.match(html, /value="normal"/);
    assert.doesNotMatch(html, /value="medium"/);
    assert.match(html, /Do not enter patient names or medical details/);
    assert.match(html, /req-neededBy/);
    assert.match(html, /Automatic email and device alerts need a confirmed hospital pin/);
    assert.match(html, /Alerts depend on donor settings/);
  } finally { router.dispose(); }
});

test('requester without a donor profile reaches My Requests', async () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/dashboard/requests'] });
  try {
    const html = await renderRouterReady(router, { user: { id: 'test-requester' }, profile: { full_name: 'Test Requester' }, donor: null, loading: false });
    assert.match(html, /My Activity/);
    assert.match(html, /Loading activity/);
  } finally { router.dispose(); }
});

test('an unknown URL renders branded recovery links inside the normal layout', () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/does-not-exist'] });
  try {
    const html = renderRouter(router);
    assert.match(html, /404/);
    assert.match(html, /We could not find this page/);
    assert.match(html, /Blood Connect/);
    assert.match(html, /href="\/"/);
    assert.match(html, /href="\/register"/);
    assert.match(html, /href="\/request"/);
    assert.equal((html.match(/<main\b/g) || []).length, 1);
    assert.doesNotMatch(html, /Hey developer|Unexpected Application Error/);
  } finally {
    router.dispose();
  }
});

test('unknown dashboard paths stay behind the profile guard', () => {
  const path = '/dashboard/does-not-exist';
  const matched = matchRoutes(routes, path);
  assert.equal(matched[0].route.element.type.name, 'ProtectedRoute');
  assert.equal(matched.at(-1).route.element.type.name, 'NotFound');
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  try {
    assert.doesNotMatch(renderRouter(router), /We could not find this page/);
    const html = renderRouter(router, { user: { id: 'synthetic-user' }, profile: { full_name: 'Test User' }, donor: null, loading: false });
    assert.match(html, /We could not find this page/);
    assert.match(html, /My Activity/);
    assert.equal((html.match(/<main\b/g) || []).length, 1);
  } finally {
    router.dispose();
  }
});

for (const path of ['/login', '/dashboard']) {
  test(`route failure at ${path} renders safe recovery without Auth or error details`, async () => {
    const detail = 'SYNTHETIC_INTERNAL_DETAIL_DO_NOT_RENDER';
    const failingRoutes = routes.map((route) => ({ ...route, loader: () => { throw new Error(detail); } }));
    const router = createMemoryRouter(failingRoutes, { initialEntries: [path] });
    try {
      await router.navigate(path);
      const html = renderToStaticMarkup(createElement(RouterProvider, { router }));
      assert.match(html, /Something went wrong/);
      assert.match(html, /Reload page/);
      assert.match(html, /Blood Connect/);
      assert.match(html, /Go home/);
      assert.doesNotMatch(html, new RegExp(`${detail}|Hey developer|Unexpected Application Error|<pre`));
    } finally {
      router.dispose();
    }
  });
}

test('admin moderation route blocks normal users and renders for admins', async () => {
  const normalRouter = createMemoryRouter(routes, { initialEntries: ['/admin'] });
  try {
    const html = await renderRouterReady(normalRouter, {
      user: { id: 'test-user' },
      profile: { full_name: 'Normal User', role: 'user' },
      donor: null,
      loading: false,
      isAdmin: false,
    });
    assert.doesNotMatch(html, /Admin Moderation/);
  } finally {
    normalRouter.dispose();
  }

  const adminRouter = createMemoryRouter(routes, { initialEntries: ['/admin'] });
  try {
    const html = await renderRouterReady(adminRouter, {
      user: { id: 'test-admin' },
      profile: { full_name: 'Admin User', role: 'admin' },
      donor: null,
      loading: false,
      isAdmin: true,
    });
    assert.match(html, /Admin Moderation/);
  } finally {
    adminRouter.dispose();
  }
});

test('unsubscribe route works without login and rejects tampered tokens', async () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/unsubscribe?token=tampered'] });
  try {
    const html = await renderRouterReady(router, { user: null, profile: null, donor: null, loading: false });
    assert.match(html, /Invalid unsubscribe link/);
  } finally {
    router.dispose();
  }
});
