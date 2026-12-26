// Server-only contract. The store must reserve jobs atomically and enforce consent,
// quotas, current access and expiry before returning a recipient address.
const eventTitles = {
  new_request: 'New matching blood request',
  accepted: 'A request response was accepted',
  withdrawn: 'A request response was withdrawn',
  updated: 'An accepted blood request was updated',
  cancelled: 'A blood request was cancelled',
  fulfilled: 'A blood request was marked fulfilled',
  expired: 'A blood request expired',
};
const groups = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
const urgencyLevels = new Set(['normal', 'high', 'critical']);
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The client must use server credentials and must never be passed to the browser.
export function createEmailStore(client) {
  async function rpc(name, args) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(`Email queue operation failed: ${name}`);
    return data;
  }
  return {
    reserve: (id) => rpc('claim_blood_email', { p_id: id }),
    async finish(id, token, outcome) {
      const saved = await rpc('finish_blood_email', { p_id: id, p_token: token,
        p_status: outcome.status, p_reason: outcome.reason, p_retryable: outcome.retryable });
      if (!saved) throw new Error('Email reservation is no longer valid.');
    },
    list: (limit = 100) => rpc('list_blood_email_work', { p_limit: limit }),
    queueNewRequest: (requestId, donorId) => rpc('queue_new_request_email', { p_request: requestId, p_donor: donorId }),
  };
}

export function renderAlertEmail(event, { unsubscribeToken } = {}) {
  if (event?.deleted === true) {
    if (!['cancelled', 'expired', 'withdrawn'].includes(event.type)) throw new Error('Invalid alert event.');
    const lines = [eventTitles[event.type], 'An account involved in this request was deleted.',
      'Open your BloodConnect dashboard for the latest status. Previously shared contacts are no longer available in the app.',
      'https://blood-connect-65z.pages.dev/dashboard'];
    if (unsubscribeToken && idPattern.test(unsubscribeToken)) {
      lines.push(`Unsubscribe from email alerts: https://blood-connect-65z.pages.dev/unsubscribe?token=${unsubscribeToken}`);
    }
    return { subject: `BloodConnect: ${eventTitles[event.type]}`, text: lines.join('\n') };
  }
  if (!event || !Object.hasOwn(eventTitles, event.type) || !idPattern.test(event.requestId)
    || !groups.has(event.bloodGroup) || !urgencyLevels.has(event.urgency)) {
    throw new Error('Invalid alert event.');
  }
  const hospital = Array.from(String(event.hospital ?? ''), (character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : character;
  }).join('').trim().slice(0, 120);
  const subject = `BloodConnect: ${eventTitles[event.type]}`;
  const lines = [eventTitles[event.type], `Blood group: ${event.bloodGroup}`, `Urgency: ${event.urgency}`,
    ...(hospital ? [`Hospital: ${hospital}`] : []),
    'Open your BloodConnect dashboard to view the latest information.',
    'https://blood-connect-65z.pages.dev/dashboard'];
  if (unsubscribeToken && idPattern.test(unsubscribeToken)) {
    lines.push(`Unsubscribe from email alerts: https://blood-connect-65z.pages.dev/unsubscribe?token=${unsubscribeToken}`);
  }
  return { subject, text: lines.join('\n') };
}

// No provider is enabled by default. A reservation token prevents concurrent sends.
// An ambiguous provider result must be reconciled before retrying to avoid duplicates.
export async function deliverAlertEmail({ eventId, store, send }) {
  if (!idPattern.test(eventId) || typeof send !== 'function') throw new Error('Invalid delivery configuration.');
  const reservation = await store.reserve(eventId);
  if (!reservation) return { status: 'skipped' };
  const { token, address, event, unsubscribeToken } = reservation;
  if (!token || !address) throw new Error('Invalid delivery reservation.');
  let message;
  try {
    message = renderAlertEmail(event, { unsubscribeToken });
  } catch {
    await store.finish(eventId, token, { status: 'failed', reason: 'invalid_event', retryable: false });
    return { status: 'failed' };
  }
  let result;
  try {
    result = await send({ to: address, ...message, idempotencyKey: eventId });
  } catch {
    result = null;
  }
  const outcome = result?.accepted === true
    ? { status: 'accepted', reason: 'provider_accepted', retryable: false }
    : result?.accepted === false
      ? { status: 'failed', reason: 'provider_rejected', retryable: result.retryable === true }
      : { status: 'failed', reason: 'delivery_unknown', retryable: false };
  await store.finish(eventId, token, outcome);
  return { status: outcome.status };
}
