// The request can be saved even when matching or an alert provider fails.
// Channel counts describe provider outcomes, never delivery or donor responses.
export function notificationSummary({ matching, channels = [] }) {
  if (matching?.status === 'failed') return ['The request was saved, but the match count could not be checked.'];
  if (matching?.status !== 'counted' || !Number.isInteger(matching.count) || matching.count < 0) {
    return ['The request was saved. Matching status is unavailable.'];
  }
  if (matching.count === 0) return ['No matching donors were found. Your request remains open.'];

  const messages = [`${matching.count} matching donor${matching.count === 1 ? '' : 's'} found.`];
  if (!channels.length) return [...messages, 'Alert status is not available yet.'];
  for (const { channel, queued = 0, sent = 0, failed = 0, skipped = 0 } of channels) {
    const label = channel === 'email' ? 'Email' : channel === 'in-app' ? 'In-app' : 'Alert';
    const counts = [
      queued && `${queued} queued`,
      sent && `${sent} accepted by the provider`,
      failed && `${failed} failed`,
      skipped && `${skipped} skipped`,
    ].filter(Boolean);
    messages.push(`${label}: ${counts.length ? counts.join(', ') : 'no outcome recorded'}.`);
  }
  return messages;
}
