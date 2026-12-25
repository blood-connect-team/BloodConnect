import { supabase } from '../lib/supabase';
import { isMockDataMode } from '../lib/dataSource';
import { mockStore } from './mockStore';
import { unwrap } from './errors';
import { normalizeEmail } from '../utils/email';

/**
 * Sends a sign-in email with a 6-digit code (and a link). Creates the account on first use.
 * The response is the same whether or not the email is registered (no user enumeration).
 */
export async function sendLoginCode(email, next = '/dashboard') {
  if (isMockDataMode) return mockStore.signIn(email);
  return unwrap(
    await supabase.auth.signInWithOtp({
      email: normalizeEmail(email),
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/login?mode=setup&next=${encodeURIComponent(next)}` },
    }),
    'Could not send the code.',
  );
}

export async function passwordLogin(email, password) {
  if (isMockDataMode) return mockStore.signIn(email);
  return unwrap(await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password }), 'Could not log in.');
}

export async function setVerifiedPassword(password) {
  if (isMockDataMode) return { user: mockStore.getUser() };
  const { user } = unwrap(await supabase.auth.getUser(), 'Could not verify your session.');
  if (!user?.email_confirmed_at) throw new Error('Verify your email before setting a password.');
  return unwrap(await supabase.auth.updateUser({ password }), 'Could not save your password.');
}

export async function requestPasswordReset(email) {
  if (isMockDataMode) return { email: normalizeEmail(email) };
  return unwrap(await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: `${window.location.origin}/login?mode=recovery`,
  }), 'Could not send the recovery email.');
}

export async function verifyLoginCode(email, code) {
  if (isMockDataMode) return mockStore.signIn(email);
  return unwrap(
    await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: String(code).trim(), type: 'email' }),
    'Could not verify the code.',
  );
}

export async function signOut() {
  if (isMockDataMode) return mockStore.signOut();
  return unwrap(await supabase.auth.signOut(), 'Could not log out.');
}

/** The database cancels/withdraws and removes the account in one transaction. */
export async function deleteMyAccount() {
  if (isMockDataMode) throw new Error('Account deletion is unavailable in the test demo.');
  unwrap(await supabase.rpc('delete_my_account'), 'Could not delete your account.');
  // The auth row is gone, so clear this browser's cached session locally.
  unwrap(await supabase.auth.signOut({ scope: 'local' }), 'Account deleted. Please reload to clear this session.');
}

/** Dev/test accounts only (preview builds with VITE_ENABLE_DEV_LOGIN=true). Real users log in by email. */
export const devLoginEnabled = import.meta.env.VITE_ENABLE_DEV_LOGIN === 'true';

/** The dev code is the account password (6+ characters, set in Supabase; never committed). */
export async function devCodeLogin(email, code) {
  if (!devLoginEnabled) throw new Error('Dev login is disabled in this build.');
  if (isMockDataMode) return mockStore.signIn(email);
  return unwrap(
    await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password: String(code).trim() }),
    'Dev login failed.',
  );
}
