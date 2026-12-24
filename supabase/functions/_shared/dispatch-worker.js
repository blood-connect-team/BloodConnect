import { initialDispatchState, nextDispatchStep, recordDispatchResult } from './dispatch-engine.js';

function distanceKm(a, b) {
  if (![a.latitude, a.longitude, b.latitude, b.longitude].every(Number.isFinite)) return null;
  const radians = (degrees) => degrees * Math.PI / 180;
  const lat = radians(b.latitude - a.latitude);
  const lon = radians(b.longitude - a.longitude);
  const h = Math.sin(lat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Pass a server-only Supabase client. Never expose this module's credentials to the browser.
export function createDispatchStore(client) {
  async function rpc(name, args) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(`Dispatch database operation failed: ${name}`);
    return data;
  }
  return {
    async snapshot(id) {
      const request = await rpc('dispatch_request_snapshot', { p_request: id });
      if (!request) return null;
      const donors = [];
      let after = null;
      while (true) {
        const page = await rpc('dispatch_candidate_page', { p_request: id, p_after: after, p_limit: 200 });
        for (const row of page) {
          donors.push({ id: row.donor_id, cityId: row.city_id, bloodGroup: row.blood_group,
            history: row.last_donation_date ? 'previous' : 'unknown', lastDonation: row.last_donation_date,
            distanceKm: distanceKm(request, row), available: true, contactable: true });
        }
        if (page.length < 200) break;
        const next = page[page.length - 1].donor_id;
        if (next === after) throw new Error('Dispatch pagination did not advance.');
        after = next;
      }
      return { request, donors, activeAcceptances: request.activeAcceptances };
    },
    async progress(id) {
      return (await rpc('read_dispatch_progress', { p_request: id }))[0] ?? null;
    },
    save(id, version, state) {
      return rpc('save_dispatch_progress', { p_request: id, p_expected: version, p_state: state });
    },
    async job(id, donor) {
      return (await rpc('read_dispatch_job', { p_request: id, p_donor: donor }))[0] ?? null;
    },
    claim(id, donor) { return rpc('claim_dispatch_job', { p_request: id, p_donor: donor }); },
    finish(id, donor, token, outcome) {
      return rpc('finish_dispatch_job', { p_request: id, p_donor: donor, p_token: token, p_outcome: outcome });
    },
  };
}

// One bounded scheduler invocation. The delivery adapter must atomically enforce quotas,
// consent and quiet hours and use the supplied idempotency key with its provider.
export async function runDispatchStep({ store, requestId, authorizeAndSend, now = Date.now }) {
  if (typeof authorizeAndSend !== 'function') throw new Error('A safe delivery adapter is required.');
  const snapshot = await store.snapshot(requestId);
  if (!snapshot) return { type: 'stopped' };
  const progress = await store.progress(requestId);
  const state = progress?.state ?? initialDispatchState();
  const step = nextDispatchStep({ ...snapshot, state, now: now() });
  let version = progress?.version ?? null;
  const save = async (value) => {
    const updated = await store.save(requestId, version, value);
    if (updated == null) return false;
    version = updated;
    return true;
  };
  if (step.type !== 'send') {
    if (JSON.stringify(step.state) !== JSON.stringify(state) && !await save(step.state)) return { type: 'retry' };
    return { type: step.type, ...(step.until ? { until: step.until } : {}) };
  }
  if (JSON.stringify(step.state) !== JSON.stringify(state) && !await save(step.state)) return { type: 'retry' };
  let job = await store.job(requestId, step.donorId);
  if (!job || !['accepted', 'skipped', 'failed'].includes(job.status)) {
    const token = await store.claim(requestId, step.donorId);
    if (!token) return { type: 'retry' };
    const outcome = await authorizeAndSend({ requestId, donorId: step.donorId, key: step.key });
    if (!['accepted', 'skipped', 'failed'].includes(outcome)) throw new Error('Invalid delivery outcome.');
    if (!await store.finish(requestId, step.donorId, token, outcome)) return { type: 'retry' };
    job = await store.job(requestId, step.donorId);
  }
  if (!job || !['accepted', 'skipped', 'failed'].includes(job.status)) return { type: 'retry' };
  const acceptedAt = job.accepted_at ? Date.parse(job.accepted_at) : now();
  if (!Number.isFinite(acceptedAt)) throw new Error('Invalid dispatch timestamp.');
  const updated = recordDispatchResult(step.state, step.donorId, job.status, acceptedAt);
  return await save(updated) ? { type: 'recorded', outcome: job.status } : { type: 'retry' };
}
