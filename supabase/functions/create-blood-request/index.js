/* global Deno */
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { verifyTurnstile } from '../_shared/turnstile.js';

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

function allowedOrigin(origin) {
  return origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173'
    || origin === 'https://blood-connect-65z.pages.dev'
    || /^https:\/\/[a-z0-9-]+\.blood-connect-65z\.pages\.dev$/.test(origin);
}

function requestPayload(form, userId, idempotencyKey) {
  if (!form || typeof form !== 'object' || Array.isArray(form)) return null;
  if (typeof idempotencyKey !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) return null;
  const hospital = String(form.hospital ?? '').trim();
  const contactPhone = String(form.contactPhone ?? '').trim();
  const bloodGroup = String(form.bloodGroup ?? '');
  const urgency = String(form.urgency ?? '');
  const bloodComponent = String(form.bloodComponent || 'not_sure');
  const cityId = Number(form.cityId);
  const units = Number(form.units);
  if (!hospital || hospital.length > 120 || !/^\+\d{8,15}$/.test(contactPhone)
    || !['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(bloodGroup)
    || !['whole_blood', 'plasma', 'platelets', 'not_sure'].includes(bloodComponent)
    || !['critical', 'high', 'normal'].includes(urgency)
    || !Number.isInteger(cityId) || cityId < 1 || !Number.isInteger(units) || units < 1 || units > 10) return null;

  const latitude = form.latitude ? Number(form.latitude) : null;
  const longitude = form.longitude ? Number(form.longitude) : null;
  return {
    p_requester_id: userId,
    p_hospital_name: hospital,
    p_patient_reference: String(form.patientReference ?? '').trim() || null,
    p_blood_group: bloodGroup,
    p_blood_component: bloodComponent,
    p_urgency: urgency,
    p_city_id: cityId,
    p_units_needed: units,
    p_contact_phone: contactPhone,
    p_notes: String(form.notes ?? '').trim() || null,
    p_hospital_address: String(form.address ?? '').trim() || null,
    p_needed_by: form.neededBy ? new Date(form.neededBy).toISOString() : null,
    p_hospital_latitude: Number.isFinite(latitude) ? latitude : null,
    p_hospital_longitude: Number.isFinite(longitude) ? longitude : null,
    p_hospital_pin_confirmed: Boolean(form.pinConfirmed),
    p_idempotency_key: idempotencyKey,
  };
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  if (!allowedOrigin(origin)) return new Response('Origin not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(origin) });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders(origin) });

  const authorization = request.headers.get('authorization') ?? '';
  const accessToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (!accessToken || !url || !anonKey || !serviceKey || !turnstileSecret) {
    return Response.json({ error: 'Request verification is not configured.' }, { status: 503, headers: corsHeaders(origin) });
  }

  try {
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !user) return Response.json({ error: 'Please sign in again.' }, { status: 401, headers: corsHeaders(origin) });
    if (!user.email_confirmed_at) return Response.json({ error: 'Verify your email before creating a request.' }, { status: 403, headers: corsHeaders(origin) });

    const payload = await request.json();
    const requestArgs = requestPayload(payload.request, user.id, payload.idempotencyKey);
    if (!requestArgs) return Response.json({ error: 'Check the request details and try again.' }, { status: 400, headers: corsHeaders(origin) });
    if (!(await verifyTurnstile(payload.turnstileToken, turnstileSecret))) {
      return Response.json({ error: 'Verification failed or expired. Complete the check and try again.' }, { status: 400, headers: corsHeaders(origin) });
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.from('blood_requests').insert({
      requester_id: requestArgs.p_requester_id,
      hospital_name: requestArgs.p_hospital_name,
      patient_reference: requestArgs.p_patient_reference,
      blood_group: requestArgs.p_blood_group,
      blood_component: requestArgs.p_blood_component,
      urgency: requestArgs.p_urgency,
      city_id: requestArgs.p_city_id,
      units_needed: requestArgs.p_units_needed,
      contact_phone: requestArgs.p_contact_phone,
      notes: requestArgs.p_notes,
      hospital_address: requestArgs.p_hospital_address,
      needed_by: requestArgs.p_needed_by,
      hospital_latitude: requestArgs.p_hospital_latitude,
      hospital_longitude: requestArgs.p_hospital_longitude,
      hospital_pin_confirmed: requestArgs.p_hospital_pin_confirmed,
      idempotency_key: requestArgs.p_idempotency_key,
    }).select('id, expires_at').single();
    if (!error) return Response.json(data, { headers: corsHeaders(origin) });
    if (error.code === '23505') {
      const { data: existing } = await admin.from('blood_requests').select('id, expires_at')
        .eq('requester_id', user.id).eq('idempotency_key', payload.idempotencyKey).maybeSingle();
      if (existing) return Response.json(existing, { headers: corsHeaders(origin) });
    }
    return Response.json({ error: error.message }, { status: 400, headers: corsHeaders(origin) });
  } catch {
    return Response.json({ error: 'Could not create the request. Please retry.' }, { status: 500, headers: corsHeaders(origin) });
  }
});
