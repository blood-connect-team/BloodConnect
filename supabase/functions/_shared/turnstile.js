export async function verifyTurnstile(token, secret, fetchImpl = fetch) {
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048 || !secret) return false;

  const body = new URLSearchParams({ secret, response: token, idempotency_key: crypto.randomUUID() });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
