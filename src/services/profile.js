import { supabase } from '../lib/supabase';
import { isMockDataMode } from '../lib/dataSource';
import { mockStore } from './mockStore';
import { unwrap } from './errors';

export async function getMyProfile(userId) {
  if (isMockDataMode) return mockStore.getMyProfile(userId);
  return unwrap(
    await supabase.from('profiles').select('id, full_name, phone, role').eq('id', userId).maybeSingle(),
    'Could not load your profile.',
  );
}

export async function getMyDonor(userId) {
  if (isMockDataMode) return mockStore.getMyDonor(userId);
  return unwrap(
    await supabase
      .from('donors')
      .select('profile_id, blood_group, city_id, area, available, available_from, notify_email, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, never_donated, last_donation_date, cities(name)')
      .eq('profile_id', userId)
      .maybeSingle(),
    'Could not load your donor details.',
  );
}

/**
 * Creates or updates the caller's profile (name + E.164 phone). Role is never sent.
 * Creation ignores an existing account ID, then updates only editable columns.
 * Never use a conflict UPDATE that includes id or role: column grants deny it.
 */
export async function saveProfile(userId, { fullName, phone }, exists) {
  if (isMockDataMode) return mockStore.saveProfile(userId, { fullName, phone });
  const values = { full_name: fullName.trim(), phone };
  const columns = 'id, full_name, phone, role';
  if (!exists) {
    const created = unwrap(await supabase.from('profiles')
      .upsert({ id: userId, ...values }, { onConflict: 'id', ignoreDuplicates: true })
      .select(columns).maybeSingle(), 'Could not save your profile.');
    if (created) return created;
  }
  return unwrap(await supabase.from('profiles').update(values).eq('id', userId)
    .select(columns).single(), 'Could not save your profile.');
}

export async function saveDonor(userId, { bloodGroup, cityId, area, available, availableFrom, neverDonated, lastDonation }) {
  if (isMockDataMode) return mockStore.saveDonor(userId, { bloodGroup, cityId, area, available, availableFrom, neverDonated, lastDonation });
  return unwrap(
    await supabase
      .from('donors')
      .upsert(
        { profile_id: userId, blood_group: bloodGroup, city_id: Number(cityId), area: area?.trim() || null, available,
          available_from: availableFrom || null, never_donated: neverDonated ?? null, last_donation_date: lastDonation || null },
        { onConflict: 'profile_id' },
      )
      .select('profile_id, blood_group, city_id, area, available')
      .single(),
    'Could not save your donor details.',
  );
}

export async function setAvailability(userId, available) {
  if (isMockDataMode) return mockStore.setAvailability(userId, available);
  return unwrap(
    await supabase.from('donors').update({ available }).eq('profile_id', userId).select('available').single(),
    'Could not update your availability.',
  );
}

export async function setEmailPreference(userId, enabled) {
  if (isMockDataMode) return mockStore.setEmailPreference(userId, enabled);
  return unwrap(await supabase.from('donors').update({ notify_email: enabled })
    .eq('profile_id', userId).select('notify_email').single(), 'Could not update email preferences.');
}

export async function setQuietHours(userId, { enabled, start, end }) {
  if (isMockDataMode) return mockStore.setQuietHours(userId, { enabled, start, end });
  return unwrap(
    await supabase
      .from('donors')
      .update({
        quiet_hours_enabled: Boolean(enabled),
        quiet_hours_start: start,
        quiet_hours_end: end,
      })
      .eq('profile_id', userId)
      .select('quiet_hours_enabled, quiet_hours_start, quiet_hours_end')
      .single(),
    'Could not update quiet hours.',
  );
}

export async function unsubscribeFromEmailAlerts(token) {
  return unwrap(
    await supabase.rpc('unsubscribe_from_email_alerts', { p_token: token }),
    'Could not process your unsubscribe request.',
  );
}

export async function getMyDonorAreaPin() {
  if (isMockDataMode) return mockStore.getMyDonorAreaPin(mockStore.getUser()?.id);
  const rows = unwrap(await supabase.rpc('get_my_donor_area_pin'), 'Could not load your area pin.');
  return rows?.[0] ?? null;
}

export async function saveMyDonorAreaPin(latitude, longitude, confirmed) {
  if (isMockDataMode) return mockStore.saveMyDonorAreaPin(mockStore.getUser()?.id, latitude, longitude, confirmed);
  return unwrap(await supabase.rpc('set_my_donor_area_pin', {
    p_lat: latitude, p_lng: longitude, p_confirmed: confirmed,
  }), 'Could not save your area pin.');
}
