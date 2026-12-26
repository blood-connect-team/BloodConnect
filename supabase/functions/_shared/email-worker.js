import { deliverAlertEmail } from './email-delivery.js';

// A push outage must not prevent independent email attempts. Do not expose
// provider exception messages, endpoints or device keys in the HTTP response.
export async function runPushChannel(work) {
  try { return await work(); }
  catch { return { status: 'worker_failed' }; }
}

// Gateway verification still needs a legacy public JWT. The runtime may inject
// a modern publishable key in SUPABASE_ANON_KEY after key migration.
export function gatewayJwtForSetup(runtimeKey, providedKey) {
  const candidate = providedKey ?? runtimeKey;
  return typeof candidate === 'string' && candidate.length <= 4096
    && /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(candidate) ? candidate : null;
}

// Only call this from a trusted server. The queue enforces current consent and quotas.
export async function drainEmailQueue(store, send, limit = 10) {
  const ids = await store.list(Math.max(1, Math.min(10, limit)));
  const counts = { accepted: 0, failed: 0, skipped: 0 };
  for (const eventId of ids) {
    const result = await deliverAlertEmail({ eventId, store, send });
    counts[result.status]++;
  }
  return counts;
}

export async function authorizedServiceRequest(header, serviceKey, apiKey) {
  const credential = apiKey?.startsWith('sb_secret_') ? apiKey
    : header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!credential || !serviceKey) return false;
  const encoder = new TextEncoder();
  const digest = (value) => crypto.subtle.digest('SHA-256', encoder.encode(value));
  const [actual, expected] = await Promise.all([digest(credential), digest(serviceKey)]);
  const a = new Uint8Array(actual);
  const b = new Uint8Array(expected);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function authorizedWakeup(timestamp, signature, token, now = Date.now()) {
  if (!/^[0-9]{10,12}$/.test(timestamp ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '')
    || !/^[a-f0-9]{64}$/.test(token ?? '') || Math.abs(now / 1000 - Number(timestamp)) > 60) return false;
  const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
  const key = await crypto.subtle.importKey('raw', bytes(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes(signature), new TextEncoder().encode(`blood-email-v1:${timestamp}`));
}
