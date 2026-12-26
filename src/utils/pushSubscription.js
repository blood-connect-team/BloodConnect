const serviceHost = /^(?:fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** Check the server-supported format without revealing a device endpoint or key. */
export function pushSubscriptionValues(subscription) {
  let endpoint;
  try { endpoint = new URL(subscription?.endpoint); } catch { /* Report a safe message below. */ }
  if (!endpoint || endpoint.protocol !== 'https:' || endpoint.username || endpoint.password
    || endpoint.port || !serviceHost.test(endpoint.hostname) || endpoint.pathname === '/'
    || subscription.endpoint.length > 2048) {
    throw new Error('This browser uses an unsupported notification service. Try a supported Chrome, Firefox, Safari or Edge browser.');
  }
  const { p256dh, auth } = subscription?.keys ?? {};
  if (!/^[A-Za-z0-9_-]{87}$/.test(p256dh ?? '') || !/^[A-Za-z0-9_-]{22}$/.test(auth ?? '')) {
    throw new Error('This browser did not provide valid device notification keys. Try again in a supported browser.');
  }
  return { p_endpoint: subscription.endpoint, p_p256dh: p256dh, p_auth: auth };
}
