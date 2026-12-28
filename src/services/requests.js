import { supabase } from '../lib/supabase';
import { isMockDataMode } from '../lib/dataSource';
import { mockStore } from './mockStore';
import { unwrap } from './errors';
import { isRequestId } from '../utils/requestForm';
import { requestCreationPayload } from '../utils/requestCreation';

export { BLOOD_COMPONENTS, BLOOD_GROUPS, URGENCY_LEVELS } from './request-options';

export async function getAcceptedDestination(requestId) {
  if (isMockDataMode) return [];
  return unwrap(await supabase.rpc('get_accepted_hospital_destination', { p_request_id: requestId }),
    'Could not load hospital directions.');
}

export async function listCities() {
  if (isMockDataMode) return mockStore.listCities();
  return unwrap(await supabase.from('cities').select('id, name, province').eq('is_active', true).order('name'), 'Could not load cities.');
}

/** Requests that match the logged-in donor (privacy-preserving database function). */
export async function getMatchingRequests() {
  if (isMockDataMode) return mockStore.getMatchingRequests();
  const pageSize = 200;
  const requests = new Map();
  for (let offset = 0; ; offset += pageSize) {
    const page = unwrap(
      await supabase.rpc('get_active_requests_for_me')
        .order('urgency').order('created_at', { ascending: false }).order('id')
        .range(offset, offset + pageSize - 1),
      'Could not load requests.',
    ) ?? [];
    for (const request of page) requests.set(request.id, request);
    if (page.length < pageSize) return [...requests.values()];
  }
}

/** Fetch one request through the same donor-authorized matching RPC. */
export async function getIncomingRequest(requestId) {
  if (!isRequestId(requestId)) return null;
  if (isMockDataMode) return mockStore.getMatchingRequests().find((row) => row.id === requestId) ?? null;
  return unwrap(await supabase.rpc('get_active_requests_for_me').eq('id', requestId).maybeSingle(),
    'Could not load this request.');
}

/** Fetch accepted responses only, in bounded pages. */
export async function getActiveResponses() {
  if (isMockDataMode) return mockStore.getMatchingRequests().filter((row) => row.my_response === 'accepted');
  const rows = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const page = unwrap(await supabase.rpc('get_active_requests_for_me').eq('my_response', 'accepted')
      .order('created_at', { ascending: false }).order('id').range(offset, offset + pageSize - 1),
    'Could not load active responses.') ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function getMyDonorHistory() {
  if (isMockDataMode) return [];
  const rows = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const page = unwrap(await supabase.rpc('get_my_donor_history')
      .order('responded_at', { ascending: false }).order('response_id')
      .range(offset, offset + pageSize - 1), 'Could not load your response history.') ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export const MY_REQUESTS_PAGE_SIZE = 100;

export async function getMyRequests(userId, cursor = null) {
  if (cursor && (!isRequestId(cursor.id) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.created_at))) {
    throw new Error('Invalid request history cursor.');
  }
  if (isMockDataMode) return mockStore.getMyRequests(userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    .filter((row) => !cursor || row.created_at < cursor.created_at || (row.created_at === cursor.created_at && row.id < cursor.id))
    .slice(0, MY_REQUESTS_PAGE_SIZE);
  let query = supabase
      .from('blood_requests')
      .select('id, blood_group, blood_component, units_needed, hospital_name, urgency, status, needed_by, expires_at, created_at, cities(name)')
      .eq('requester_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false });
  if (cursor) query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  return unwrap(await query.limit(MY_REQUESTS_PAGE_SIZE), 'Could not load your requests.') ?? [];
}

export async function getMyRequest(userId, requestId) {
  if (!isRequestId(requestId)) return null;
  if (isMockDataMode) return mockStore.getMyRequest(userId, requestId);
  return unwrap(
    await supabase.from('blood_requests')
      .select('id, blood_group, blood_component, units_needed, hospital_name, hospital_address, hospital_latitude, hospital_longitude, hospital_pin_confirmed, urgency, status, needed_by, expires_at, extension_used, created_at, notes, patient_reference, contact_phone, cities(name)')
      .eq('requester_id', userId).eq('id', requestId).maybeSingle(),
    'Could not load your request.',
  );
}

export async function extendRequest(requestId, hours) {
  return unwrap(await supabase.rpc('extend_my_blood_request', { p_request_id: requestId, p_hours: hours }),
    'Could not extend the request.');
}

export async function editRequest(requestId, { units, neededBy, notes, contactPhone }) {
  if (isMockDataMode) throw new Error('Request editing is unavailable in mock mode.');
  return unwrap(await supabase.rpc('edit_my_blood_request', {
    p_request_id: requestId, p_units: Number(units),
    p_needed_by: neededBy ? new Date(neededBy).toISOString() : null,
    p_notes: notes.trim() || null, p_contact_phone: contactPhone,
  }), 'Could not save request changes.');
}

/** Check only the caller's recent active requests before creating another. */
export async function findSimilarRequest(userId, bloodGroup, cityId, now = new Date()) {
  if (isMockDataMode) return mockStore.findSimilarRequest(userId, bloodGroup, cityId);
  const since = new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString();
  const time = now.toISOString();
  return unwrap(
    await supabase.from('blood_requests').select('id, blood_group, idempotency_key')
      .eq('requester_id', userId).eq('blood_group', bloodGroup).eq('city_id', Number(cityId))
      .eq('status', 'active').gte('created_at', since).gt('expires_at', time)
      .or(`needed_by.is.null,needed_by.gt.${time}`)
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    'Could not check for similar requests.',
  );
}

export async function createRequest(userId, form, idempotencyKey, turnstileToken) {
  if (isMockDataMode) return mockStore.createRequest(userId, form, idempotencyKey);
  const result = await supabase.functions.invoke('create-blood-request', {
    body: requestCreationPayload(form, idempotencyKey, turnstileToken),
  });
  if (result.error) {
    const body = await result.error.context?.json?.().catch(() => null);
    return unwrap({ data: null, error: { ...result.error, message: body?.error || result.error.message } }, 'Could not create the request.');
  }
  return unwrap(result, 'Could not create the request.');
}

export async function countMatchingDonors(requestId) {
  if (isMockDataMode) return mockStore.countMatchingDonors(requestId);
  return unwrap(await supabase.rpc('count_matching_donors', { p_request_id: requestId }), 'Could not count matching donors.');
}

export async function cancelRequest(requestId) {
  if (isMockDataMode) return mockStore.cancelRequest(requestId);
  return unwrap(
    await supabase.from('blood_requests').update({ status: 'cancelled' }).eq('id', requestId).select('id, status').single(),
    'Could not cancel the request.',
  );
}

/** Mark an active request fulfilled after the owner confirms with the hospital. */
export async function fulfillRequest(userId, requestId) {
  if (isMockDataMode) return mockStore.fulfillRequest(userId, requestId);
  const now = new Date().toISOString();
  return unwrap(
    await supabase.from('blood_requests').update({ status: 'fulfilled' })
      .eq('id', requestId).eq('requester_id', userId).eq('status', 'active')
      .gt('expires_at', now).or(`needed_by.is.null,needed_by.gt.${now}`)
      .select('id, status').single(),
    'Could not mark the request fulfilled.',
  );
}

/**
 * Donor accepts or withdraws from a request. The first answer inserts a row; later changes
 * update its status (one row per donor per request).
 */
export async function setMyResponse(userId, requestId, status, hasRow) {
  if (isMockDataMode) return mockStore.setMyResponse(userId, requestId, status);
  const query = hasRow
    ? supabase.from('request_responses').update({ status }).eq('request_id', requestId).eq('donor_id', userId)
    : supabase.from('request_responses').insert({ request_id: requestId, donor_id: userId, status });
  return unwrap(await query.select('id, status').single(), 'Could not save your response.');
}

/** Contact details the database lets the caller see for this request (see get_request_contacts). */
export async function getRequestContacts(requestId) {
  if (isMockDataMode) return mockStore.getRequestContacts(requestId);
  return unwrap(await supabase.rpc('get_request_contacts', { p_request_id: requestId }), 'Could not load contact details.');
}

/** Only the request owner can confirm one accepted response as Donated or Did not come (#55). */
export async function confirmDonation(responseId, outcome) {
  if (!isRequestId(responseId) || !['donated', 'did_not_come'].includes(outcome)) {
    throw new Error('Choose Donated or Did not come for a valid response.');
  }
  return unwrap(
    await supabase.rpc('confirm_donation', { p_response_id: responseId, p_outcome: outcome }).single(),
    'Could not save the donation confirmation.',
  );
}

/** Accepted responses and their confirmation status on the owner's active request (#55). */
export async function getMyRequestDonationStatus(requestId) {
  if (isMockDataMode) return [];
  if (!isRequestId(requestId)) return [];
  return unwrap(
    await supabase.rpc('get_my_request_donation_status', { p_request_id: requestId }),
    'Could not load donation confirmations.',
  );
}

/** The signed-in donor's own confirmation outcomes, tied to response_id (#55). */
export async function getMyDonationConfirmations() {
  if (isMockDataMode) return [];
  return unwrap(await supabase.rpc('get_my_donation_confirmations'), 'Could not load your donation status.');
}
