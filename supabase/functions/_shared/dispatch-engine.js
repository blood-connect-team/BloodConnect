// Pure planning logic. The server adapter must persist state and reserve each
// idempotency key atomically before sending. No network or personal data here.
const radii = [5, 10, 20, Infinity];
const tiers = ['never', 'dated', 'unknown'];
const completed = new Set(['accepted', 'skipped', 'failed']);

export function initialDispatchState() {
  return { area: 0, tier: 0, firstAcceptedAt: null, results: {} };
}

function historyTier(donor, now) {
  if (donor.history === 'never') return 'never';
  if (donor.history !== 'previous' || !/^\d{4}-\d{2}-\d{2}$/.test(donor.lastDonation ?? '')) return 'unknown';
  const date = Date.parse(`${donor.lastDonation}T00:00:00Z`);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== donor.lastDonation || date > now) return 'unknown';
  return 'dated';
}

function inArea(distance, area) {
  const valid = Number.isFinite(distance) && distance >= 0;
  if (area === radii.length - 1) return !valid || distance > radii[area - 1];
  return valid && distance <= radii[area] && (area === 0 || distance > radii[area - 1]);
}

/** Plan one action using a fresh, server-authorized snapshot. Times are epoch milliseconds. */
export function nextDispatchStep({ request, donors, state, now, activeAcceptances }) {
  if (request.status !== 'active' || !Number.isFinite(now) || !Number.isFinite(request.expiresAt) || request.expiresAt <= now
    || (request.neededBy != null && request.neededBy <= now) || !request.supportedCity) {
    return { type: 'stopped', state };
  }
  if (request.locationConfirmed !== true) return { type: 'blocked', reason: 'hospital-location', state };
  if (!Number.isInteger(request.units) || request.units < 1 || !Number.isInteger(activeAcceptances) || activeAcceptances < 0) {
    throw new Error('Invalid contact target or acceptance count.');
  }
  if (activeAcceptances >= request.units) return { type: 'paused', state };

  let cursor = { ...state };
  while (cursor.area < radii.length) {
    const tier = tiers[cursor.tier];
    const candidates = donors.filter((donor) => donor.id !== request.ownerId
      && donor.cityId === request.cityId && donor.bloodGroup === request.bloodGroup
      && donor.available === true && donor.contactable === true
      && (donor.availableFrom == null || donor.availableFrom <= now)
      && inArea(donor.distanceKm, cursor.area) && historyTier(donor, now) === tier
      && !completed.has(cursor.results[donor.id]?.outcome));
    candidates.sort((a, b) => (tier === 'dated' ? a.lastDonation.localeCompare(b.lastDonation) : 0)
      || String(a.id).localeCompare(String(b.id)));
    if (candidates.length) {
      const donorId = candidates[0].id;
      return { type: 'send', donorId, key: JSON.stringify([request.id, donorId, 'new-request']), state: cursor };
    }
    if (cursor.firstAcceptedAt != null && now < cursor.firstAcceptedAt + 60_000) {
      return { type: 'wait', until: cursor.firstAcceptedAt + 60_000, state: cursor };
    }
    const nextTier = cursor.tier + 1;
    cursor = { ...cursor, area: nextTier === tiers.length ? cursor.area + 1 : cursor.area,
      tier: nextTier % tiers.length, firstAcceptedAt: null };
  }
  return { type: 'exhausted', state: cursor };
}

/** Record a terminal adapter result. Retryable failures remain the adapter's responsibility. */
export function recordDispatchResult(state, donorId, outcome, now) {
  if (!completed.has(outcome)) throw new Error('Invalid dispatch outcome.');
  if (completed.has(state.results[donorId]?.outcome)) return state;
  return { ...state, firstAcceptedAt: outcome === 'accepted' ? (state.firstAcceptedAt ?? now) : state.firstAcceptedAt,
    results: { ...state.results, [donorId]: { outcome } } };
}
