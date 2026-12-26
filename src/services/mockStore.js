import { DEFAULT_QUIET_HOURS_START, DEFAULT_QUIET_HOURS_END, validateQuietHours, normalizeTimeHHMM } from '../utils/alertPreferences.js';

const SYNTHETIC_CITY = { id: 1, name: 'Karachi', province: 'Sindh' };

const DONOR_USER_ID = '00000000-0000-4000-a047-000000000001';
const REQUESTER_USER_ID = '00000000-0000-4000-a047-000000000002';

function makeUser(id, email) {
  return { id, email, email_confirmed_at: '2026-12-01T00:00:00.000Z' };
}

function futureIso(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

function initialState() {
  return {
    scenario: 'success', // 'success' | 'empty' | 'error'
    preset: 'donor', // 'donor' | 'requester' | 'signed_out'
    profiles: {
      [DONOR_USER_ID]: { id: DONOR_USER_ID, full_name: 'Synthetic Donor', phone: '+923000000001', role: 'user' },
      [REQUESTER_USER_ID]: { id: REQUESTER_USER_ID, full_name: 'Synthetic Requester', phone: '+923000000002', role: 'user' },
    },
    donors: {
      [DONOR_USER_ID]: {
        profile_id: DONOR_USER_ID,
        blood_group: 'O+',
        city_id: 1,
        area: 'Gulshan-e-Iqbal',
        available: true,
        available_from: null,
        notify_email: true,
        quiet_hours_enabled: false,
        quiet_hours_start: DEFAULT_QUIET_HOURS_START,
        quiet_hours_end: DEFAULT_QUIET_HOURS_END,
        never_donated: true,
        last_donation_date: null,
        cities: { name: 'Karachi' },
      },
    },
    areaPins: {},
    requests: [
      {
        id: '00000000-0000-4000-b047-000000000001',
        requester_id: REQUESTER_USER_ID,
        blood_group: 'O+',
        units_needed: 2,
        city_id: 1,
        city: 'Karachi',
        cities: { name: 'Karachi' },
        hospital_name: 'Synthetic Civil Hospital',
        hospital_address: 'Synthetic Campus Road, Karachi',
        hospital_latitude: 24.8607,
        hospital_longitude: 67.0011,
        hospital_pin_confirmed: true,
        urgency: 'critical',
        status: 'active',
        needed_by: futureIso(12),
        expires_at: futureIso(48),
        created_at: new Date().toISOString(),
        notes: 'Synthetic mock request for development testing.',
        patient_reference: 'Mock family case',
        contact_phone: '+923000000002',
        idempotency_key: '00000000-0000-4000-c047-000000000001',
      },
      {
        id: '00000000-0000-4000-b047-000000000002',
        requester_id: REQUESTER_USER_ID,
        blood_group: 'O+',
        units_needed: 1,
        city_id: 1,
        city: 'Karachi',
        cities: { name: 'Karachi' },
        hospital_name: 'Synthetic Jinnah Ward',
        hospital_address: null,
        hospital_latitude: null,
        hospital_longitude: null,
        hospital_pin_confirmed: false,
        urgency: 'high',
        status: 'active',
        needed_by: null,
        expires_at: futureIso(36),
        created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
        notes: null,
        patient_reference: null,
        contact_phone: '+923000000002',
        idempotency_key: '00000000-0000-4000-c047-000000000002',
      },
    ],
    responses: {}, // `${requestId}:${donorId}` -> 'accepted' | 'withdrawn'
  };
}

export function createMockStore() {
  let state = initialState();
  const authListeners = new Set();
  const stateListeners = new Set();

  function currentSession() {
    if (state.preset === 'signed_out') return null;
    const user = state.preset === 'requester'
      ? makeUser(REQUESTER_USER_ID, 'mock-requester@example.test')
      : makeUser(DONOR_USER_ID, 'mock-donor@example.test');
    return { user };
  }

  function notifyAuth(event = 'SIGNED_IN') {
    const session = currentSession();
    for (const listener of authListeners) listener(event, session);
    for (const listener of stateListeners) listener(getSnapshot());
  }

  function notifyState() {
    for (const listener of stateListeners) listener(getSnapshot());
  }

  function assertNotError() {
    if (state.scenario === 'error') {
      throw new Error('Mock error: simulated failure in development mode.');
    }
  }

  function getSnapshot() {
    return { scenario: state.scenario, preset: state.preset };
  }

  return {
    getSnapshot,
    subscribeState(listener) {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    subscribeAuth(callback) {
      authListeners.add(callback);
      callback('INITIAL_SESSION', currentSession());
      return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } };
    },
    setScenario(scenario) {
      state.scenario = scenario;
      notifyState();
    },
    setPreset(preset) {
      state.preset = preset;
      notifyAuth(preset === 'signed_out' ? 'SIGNED_OUT' : 'SIGNED_IN');
    },
    reset() {
      state = initialState();
      notifyAuth('SIGNED_IN');
    },
    signIn(email) {
      assertNotError();
      const lower = String(email || '').toLowerCase();
      state.preset = lower.includes('requester') ? 'requester' : 'donor';
      const session = currentSession();
      notifyAuth('SIGNED_IN');
      return { user: session.user, session };
    },
    signOut() {
      state.preset = 'signed_out';
      notifyAuth('SIGNED_OUT');
    },
    getUser() {
      return currentSession()?.user ?? null;
    },
    getMyProfile(userId) {
      assertNotError();
      return state.profiles[userId] ? { ...state.profiles[userId] } : null;
    },
    getMyDonor(userId) {
      assertNotError();
      return state.donors[userId] ? { ...state.donors[userId] } : null;
    },
    saveProfile(userId, { fullName, phone }) {
      assertNotError();
      const updated = { id: userId, full_name: fullName.trim(), phone, role: state.profiles[userId]?.role ?? 'user' };
      state.profiles[userId] = updated;
      return { ...updated };
    },
    saveDonor(userId, { bloodGroup, cityId, area, available, availableFrom, neverDonated, lastDonation }) {
      assertNotError();
      const existing = state.donors[userId] ?? {};
      const updated = {
        ...existing,
        profile_id: userId,
        blood_group: bloodGroup,
        city_id: Number(cityId),
        area: area?.trim() || null,
        available,
        available_from: availableFrom || null,
        never_donated: neverDonated ?? null,
        last_donation_date: lastDonation || null,
        notify_email: existing.notify_email ?? true,
        quiet_hours_enabled: existing.quiet_hours_enabled ?? false,
        quiet_hours_start: existing.quiet_hours_start ?? DEFAULT_QUIET_HOURS_START,
        quiet_hours_end: existing.quiet_hours_end ?? DEFAULT_QUIET_HOURS_END,
        cities: { name: SYNTHETIC_CITY.name },
      };
      state.donors[userId] = updated;
      return { ...updated };
    },
    setAvailability(userId, available) {
      assertNotError();
      if (!state.donors[userId]) throw new Error('Donor profile not found.');
      state.donors[userId].available = available;
      return { available };
    },
    setEmailPreference(userId, enabled) {
      assertNotError();
      if (!state.donors[userId]) throw new Error('Donor profile not found.');
      state.donors[userId].notify_email = enabled;
      return { notify_email: enabled };
    },
    setQuietHours(userId, { enabled, start, end }) {
      assertNotError();
      const donor = state.donors[userId];
      if (!donor) throw new Error('Donor profile not found.');
      // The database requires valid distinct times even when the window is off.
      const error = validateQuietHours({ enabled: true, start, end });
      if (error) throw new Error(error);
      const values = { quiet_hours_enabled: Boolean(enabled),
        quiet_hours_start: normalizeTimeHHMM(start), quiet_hours_end: normalizeTimeHHMM(end) };
      Object.assign(donor, values);
      return { ...values };
    },
    getMyDonorAreaPin(userId) {
      assertNotError();
      return state.areaPins[userId] ?? null;
    },
    saveMyDonorAreaPin(userId, latitude, longitude, confirmed) {
      assertNotError();
      state.areaPins[userId] = { latitude, longitude, confirmed };
      return state.areaPins[userId];
    },
    listCities() {
      assertNotError();
      if (state.scenario === 'empty') return [];
      return [SYNTHETIC_CITY];
    },
    getMatchingRequests() {
      assertNotError();
      if (state.scenario === 'empty') return [];
      const userId = currentSession()?.user?.id;
      const donor = state.donors[userId];
      if (!donor) return [];
      return state.requests
        .filter((r) => {
          const myResponse = state.responses[`${r.id}:${userId}`] ?? null;
          if (r.requester_id === userId || r.status !== 'active') return false;
          if (myResponse === 'accepted') return true;
          return donor.available && r.blood_group === donor.blood_group && r.city_id === donor.city_id;
        })
        .map((r) => ({
          id: r.id,
          blood_group: r.blood_group,
          units_needed: r.units_needed,
          city: r.city,
          hospital_name: r.hospital_name,
          urgency: r.urgency,
          needed_by: r.needed_by,
          expires_at: r.expires_at,
          created_at: r.created_at,
          my_response: state.responses[`${r.id}:${userId}`] ?? null,
          notes: r.notes,
        }));
    },
    getMyRequests(userId) {
      assertNotError();
      if (state.scenario === 'empty') return [];
      return state.requests.filter((r) => r.requester_id === userId).map((r) => ({ ...r }));
    },
    getMyRequest(userId, requestId) {
      assertNotError();
      const found = state.requests.find((r) => r.id === requestId && r.requester_id === userId);
      return found ? { ...found } : null;
    },
    findSimilarRequest(userId, bloodGroup, cityId) {
      assertNotError();
      return state.requests.find((r) => r.requester_id === userId && r.blood_group === bloodGroup
        && r.city_id === Number(cityId) && r.status === 'active') ?? null;
    },
    createRequest(userId, form, idempotencyKey) {
      assertNotError();
      const existing = state.requests.find((r) => r.requester_id === userId && r.idempotency_key === idempotencyKey);
      if (existing) return { id: existing.id, expires_at: existing.expires_at };
      const id = crypto.randomUUID();
      const expiresAt = futureIso(48);
      state.requests.unshift({
        id,
        requester_id: userId,
        blood_group: form.bloodGroup,
        blood_component: form.bloodComponent || 'not_sure',
        units_needed: Number(form.units),
        city_id: Number(form.cityId),
        city: SYNTHETIC_CITY.name,
        cities: { name: SYNTHETIC_CITY.name },
        hospital_name: form.hospital.trim(),
        hospital_address: form.address?.trim() || null,
        hospital_latitude: form.latitude?.trim() ? Number(form.latitude) : null,
        hospital_longitude: form.longitude?.trim() ? Number(form.longitude) : null,
        hospital_pin_confirmed: Boolean(form.pinConfirmed),
        urgency: form.urgency,
        status: 'active',
        needed_by: form.neededBy ? new Date(form.neededBy).toISOString() : null,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
        notes: form.notes?.trim() || null,
        patient_reference: form.patientReference?.trim() || null,
        contact_phone: form.contactPhone,
        idempotency_key: idempotencyKey,
      });
      return { id, expires_at: expiresAt };
    },
    countMatchingDonors() {
      assertNotError();
      return state.scenario === 'empty' ? 0 : 1;
    },
    cancelRequest(requestId) {
      assertNotError();
      const r = state.requests.find((item) => item.id === requestId);
      if (!r) throw new Error('Request not found.');
      r.status = 'cancelled';
      return { id: r.id, status: r.status };
    },
    fulfillRequest(userId, requestId) {
      assertNotError();
      const r = state.requests.find((item) => item.id === requestId && item.requester_id === userId && item.status === 'active');
      if (!r) throw new Error('Could not mark the request fulfilled.');
      r.status = 'fulfilled';
      return { id: r.id, status: r.status };
    },
    setMyResponse(userId, requestId, status) {
      assertNotError();
      state.responses[`${requestId}:${userId}`] = status;
      return { id: requestId, status };
    },
    getRequestContacts(requestId) {
      assertNotError();
      const userId = currentSession()?.user?.id;
      const req = state.requests.find((r) => r.id === requestId);
      if (!req || req.status !== 'active') return [];
      if (req.requester_id === userId) {
        return Object.entries(state.responses)
          .filter(([key, val]) => key.startsWith(`${requestId}:`) && val === 'accepted')
          .map(([key]) => {
            const donorId = key.split(':')[1];
            const p = state.profiles[donorId];
            return { party: 'donor', full_name: p?.full_name ?? 'Synthetic Donor', phone: p?.phone ?? '+923000000001', hospital_name: null };
          });
      }
      if (state.responses[`${requestId}:${userId}`] === 'accepted') {
        const owner = state.profiles[req.requester_id];
        return [{ party: 'requester', full_name: owner?.full_name ?? 'Synthetic Requester', phone: req.contact_phone, hospital_name: req.hospital_name }];
      }
      return [];
    },
  };
}

export const mockStore = createMockStore();
