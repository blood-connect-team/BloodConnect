import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createServer } from 'vite';

let server;
let auth;
let client;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  auth = await server.ssrLoadModule('/src/services/auth.js');
  ({ supabase: client } = await server.ssrLoadModule('/src/lib/supabase.js'));
});
after(async () => { await server?.close(); });

test('normal password login preserves the password and sends no verification email', async () => {
  let received;
  client.auth.signInWithPassword = async (args) => { received = args; return { data: { user: { id: 'synthetic' } } }; };
  client.auth.signInWithOtp = () => assert.fail('Normal login must not send an OTP.');
  await auth.passwordLogin(' User@Example.test ', ' synthetic password ');
  assert.deepEqual(received, { email: 'user@example.test', password: ' synthetic password ' });
});

test('password setup refuses an unverified user before updating credentials', async () => {
  client.auth.getUser = async () => ({ data: { user: { id: 'synthetic', email_confirmed_at: null } } });
  client.auth.updateUser = () => assert.fail('Unverified users must not set a password.');
  await assert.rejects(auth.setVerifiedPassword('synthetic password'), /Verify your email/);
});

test('verified password setup uses the authenticated update API', async () => {
  let received;
  client.auth.getUser = async () => ({ data: { user: { id: 'synthetic', email_confirmed_at: '2026-01-01' } } });
  client.auth.updateUser = async (args) => { received = args; return { data: { user: { id: 'synthetic' } } }; };
  await auth.setVerifiedPassword('synthetic password');
  assert.deepEqual(received, { password: 'synthetic password' });
});

test('account deletion clears the browser session only after the server succeeds', async () => {
  const calls = [];
  client.rpc = async (name) => { calls.push(name); return { data: null, error: null }; };
  client.auth.signOut = async (options) => { calls.push(options); return { error: null }; };
  await auth.deleteMyAccount();
  assert.deepEqual(calls, ['delete_my_account', { scope: 'local' }]);

  calls.length = 0;
  client.rpc = async () => ({ data: null, error: { message: 'Server rejected deletion' } });
  await assert.rejects(auth.deleteMyAccount(), /Server rejected deletion/);
  assert.deepEqual(calls, []);
});
