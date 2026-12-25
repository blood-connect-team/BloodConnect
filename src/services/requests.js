import { supabase } from '../lib/supabase';
import { isMockDataMode } from '../lib/dataSource';
import { mockStore } from './mockStore';
import { unwrap } from './errors';
import { isRequestId } from '../utils/requestForm';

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

export async function getMyRequests(userId) {
  if (isMockDataMode) return mockStore.getMyRequests(userId);
  return unwrap(
    await supabase
      .from('blood_requests')
      .select('id, blood_group, blood_component, units_needed, hospital_name, urgency, status, needed_by, expires_at, created_at, cities(name)')
      .eq('requester_id', userId)
      .order('created_at', { ascending: false }),
    'Could not load your requests.',
  );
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

export async function createRequest(userId, form, idempotencyKey) {
  if (isMockDataMode) return mockStore.createRequest(userId, form, idempotencyKey);
  const response = await supabase
      .from('blood_requests')
      .insert({
        requester_id: userId,
        hospital_name: form.hospital.trim(),
        patient_reference: form.patientReference?.trim() || null,
        blood_group: form.bloodGroup,
        blood_component: form.bloodComponent || 'not_sure',
        urgency: form.urgency,
        city_id: Number(form.cityId),
        units_needed: Number(form.units),
        contact_phone: form.contactPhone,
        notes: form.notes?.trim() || null,
        hospital_address: form.address?.trim() || null,
        needed_by: form.neededBy ? new Date(form.neededBy).toISOString() : null,
        hospital_latitude: form.latitude?.trim() ? Number(form.latitude) : null,
        hospital_longitude: form.longitude?.trim() ? Number(form.longitude) : null,
        hospital_pin_confirmed: Boolean(form.pinConfirmed),
        idempotency_key: idempotencyKey,
      })
      .select('id, expires_at')
      .single();
  if (response.error?.code === '23505') {
    const existing = unwrap(
      await supabase.from('blood_requests').select('id, expires_at')
        .eq('requester_id', userId).eq('idempotency_key', idempotencyKey).maybeSingle(),
      'Could not recover the original request.',
    );
    if (existing) return existing;
  }
  return unwrap(response, 'Could not create the request.');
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
