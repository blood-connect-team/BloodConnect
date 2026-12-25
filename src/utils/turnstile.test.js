import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyTurnstile } from '../../supabase/functions/_shared/turnstile.js';

test('Turnstile verification fails closed for missing configuration or tokens', async () => {
  assert.equal(await verifyTurnstile('', 'secret'), false);
  assert.equal(await verifyTurnstile('token', ''), false);
  assert.equal(await verifyTurnstile('x'.repeat(2049), 'secret'), false);
});

test('Turnstile verifier posts token and secret to Siteverify and accepts only success', async () => {
  let request;
  const verified = await verifyTurnstile('synthetic-token', 'synthetic-secret', async (url, options) => {
    request = { url, options };
    return { ok: true, async json() { return { success: true }; } };
  });
  assert.equal(verified, true);
  assert.equal(request.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.body.get('response'), 'synthetic-token');
  assert.equal(request.options.body.get('secret'), 'synthetic-secret');
});

test('Turnstile verifier rejects invalid responses and provider failures', async () => {
  assert.equal(await verifyTurnstile('bad', 'secret', async () => ({ ok: true, async json() { return { success: false }; } })), false);
  assert.equal(await verifyTurnstile('token', 'secret', async () => ({ ok: false, async json() { return { success: true }; } })), false);
  assert.equal(await verifyTurnstile('token', 'secret', async () => { throw new Error('offline'); }), false);
});
