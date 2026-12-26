-- Actual edits use the same private outbox as other status events (#191).
alter table blood_mail_private.alerts drop constraint alerts_kind_check;
alter table blood_mail_private.alerts add constraint alerts_kind_check
  check (kind in ('new_request', 'accepted', 'withdrawn', 'cancelled', 'fulfilled', 'expired', 'updated'));

create or replace function blood_mail_private.inbox_status_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind in ('accepted','withdrawn','cancelled','fulfilled','expired','updated') then
    insert into public.notifications(recipient_id, request_id, channel, kind, status, event_key)
    values (new.recipient_id, new.request_id, 'in_app', new.kind, 'queued', new.event_key)
    on conflict (recipient_id, kind, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function blood_mail_private.inbox_status_event() from public, anon, authenticated, service_role;

create or replace function public.edit_my_blood_request(
  p_request_id uuid, p_units smallint, p_needed_by timestamptz,
  p_notes text, p_contact_phone public.phone_e164
)
returns public.blood_requests
language plpgsql security definer set search_path = '' as $$
declare result public.blood_requests%rowtype;
  changed boolean;
  event_id uuid;
begin
  select * into result from public.blood_requests where id = p_request_id for update;
  if not found or (select auth.uid()) is null or result.requester_id <> (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Only the request owner can edit it.';
  end if;
  if result.status <> 'active' or result.expires_at <= now()
    or (result.needed_by is not null and result.needed_by <= now()) then
    raise exception using errcode = '42501', message = 'This request is no longer active.';
  end if;
  if p_units is null or p_units not between 1 and 10 or char_length(p_notes) > 500
    or p_contact_phone is null or (p_needed_by is not null and p_needed_by <= now()) then
    raise exception using errcode = '23514', message = 'Check the request details.';
  end if;
  changed := (result.units_needed, result.needed_by, result.notes, result.contact_phone)
    is distinct from (p_units, p_needed_by, nullif(btrim(p_notes), ''), p_contact_phone);
  if not changed then return result; end if;
  update public.blood_requests set units_needed = p_units, needed_by = p_needed_by,
    notes = nullif(btrim(p_notes), ''), contact_phone = p_contact_phone
    where id = p_request_id returning * into result;
  event_id := gen_random_uuid();
  insert into blood_mail_private.alerts (recipient_id, request_id, kind, event_key, response_id)
    select x.donor_id, result.id, 'updated', event_id, x.id
    from public.request_responses x where x.request_id = result.id and x.status = 'accepted'
    on conflict (request_id, recipient_id, kind, event_key) do nothing;
  return result;
end;
$$;
revoke all on function public.edit_my_blood_request(uuid, smallint, timestamptz, text, public.phone_e164) from public, anon;
grant execute on function public.edit_my_blood_request(uuid, smallint, timestamptz, text, public.phone_e164) to authenticated;


create or replace function public.claim_blood_email(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a blood_mail_private.alerts%rowtype;
  r public.blood_requests%rowtype;
  d public.donors%rowtype;
  address text;
  token uuid := gen_random_uuid();
  unsub_token uuid;
  valid boolean := false;
  count_recent integer;
begin
  select * into a from blood_mail_private.alerts where id = p_id for update;
  if not found then return null; end if;
  if a.status = 'leased' and a.lease_until <= now() then
    update blood_mail_private.alerts
      set status = 'failed', reason = 'delivery_unknown', retryable = false,
          lease_token = null, lease_until = null
      where id = p_id;
    return null;
  end if;
  if not (a.status = 'queued' or (a.status = 'failed' and a.retryable and a.attempts < 2)) then
    return null;
  end if;

  select * into r from public.blood_requests where id = a.request_id for update;
  select * into d from public.donors where profile_id = a.recipient_id;
  select u.email into address from auth.users u where u.id = a.recipient_id and u.email_confirmed_at is not null;

  -- Requester-only accounts (no donor row) have no email alerts in v1; status updates use the private inbox.
  if address is null or d.profile_id is null or not d.notify_email then
    update blood_mail_private.alerts
      set status = 'skipped', reason = 'preference', retryable = false
      where id = p_id;
    return null;
  end if;

  if a.kind = 'new_request' then
    valid := r.status = 'active' and r.expires_at > now() and (r.needed_by is null or r.needed_by > now())
      and d.available and d.notify_email and d.city_id = r.city_id
      and d.blood_group = r.blood_group and (d.available_from is null or d.available_from <= current_date)
      and exists (select 1 from public.cities c where c.id = r.city_id and c.is_active and c.name = 'Karachi')
      and (select count(*) from public.request_responses x where x.request_id = r.id and x.status = 'accepted') < r.units_needed
      and not exists (select 1 from public.request_responses x where x.request_id = r.id and x.donor_id = a.recipient_id and x.status = 'accepted');
  elsif a.kind = 'updated' then
    valid := r.status = 'active' and r.expires_at > now()
      and (r.needed_by is null or r.needed_by > now())
      and exists (select 1 from public.request_responses x where x.id = a.response_id
        and x.request_id = r.id and x.donor_id = a.recipient_id and x.status = 'accepted');
  elsif a.kind in ('accepted', 'withdrawn') then
    valid := r.requester_id = a.recipient_id and exists (
      select 1 from public.request_responses x
      where x.id = a.response_id and x.request_id = r.id and x.status::text = a.kind
    );
  else
    valid := r.status::text = a.kind and exists (
      select 1 from public.request_responses x
      where x.id = a.response_id and x.request_id = r.id and x.donor_id = a.recipient_id
    );
  end if;

  if valid is distinct from true then
    update blood_mail_private.alerts
      set status = 'skipped', reason = 'stale', retryable = false
      where id = p_id;
    return null;
  end if;

  -- Critical new requests skip quiet hours, never opt-out or rolling cap.
  if not (a.kind = 'new_request' and r.urgency = 'critical')
    and blood_mail_private.is_in_quiet_hours(d.quiet_hours_enabled, d.quiet_hours_start, d.quiet_hours_end, now()) then
    update blood_mail_private.alerts
      set status = 'skipped', reason = 'quiet_hours', retryable = false
      where id = p_id;
    return null;
  end if;

  if a.kind = 'new_request' then
    perform pg_advisory_xact_lock(hashtextextended(a.recipient_id::text, 0));
    select count(*) into count_recent from blood_mail_private.alerts q
    where q.recipient_id = a.recipient_id and q.kind = 'new_request' and q.id <> a.id
      and q.reserved_at > now() - interval '24 hours'
      and (q.status in ('leased', 'accepted') or q.reason = 'delivery_unknown');
    if count_recent >= 3 then
      update blood_mail_private.alerts
        set status = 'skipped', reason = 'quota', retryable = false
        where id = p_id;
      return null;
    end if;
  end if;

  insert into blood_mail_private.unsubscribe_tokens (recipient_id)
  values (a.recipient_id)
  on conflict (recipient_id) do nothing;
  select t.token into unsub_token
  from blood_mail_private.unsubscribe_tokens t
  where t.recipient_id = a.recipient_id;

  update blood_mail_private.alerts
    set status = 'leased', attempts = attempts + 1, retryable = false,
        reason = null, lease_token = token, lease_until = now() + interval '2 minutes', reserved_at = now()
    where id = p_id;

  return jsonb_build_object(
    'token', token,
    'address', address,
    'unsubscribeToken', unsub_token,
    'event', jsonb_build_object(
      'type', a.kind,
      'requestId', r.id,
      'bloodGroup', r.blood_group,
      'urgency', r.urgency,
      'hospital', r.hospital_name
    )
  );
end;
$$;

create or replace function public.claim_blood_push(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j blood_push_private.jobs%rowtype; s blood_push_private.subscriptions%rowtype;
  a blood_mail_private.alerts%rowtype; r public.blood_requests%rowtype; token uuid := gen_random_uuid();
begin
  select * into j from blood_push_private.jobs where id = p_id for update;
  if found and j.status = 'leased' and j.lease_until <= now() then
    update blood_push_private.jobs set status = 'failed', lease_token = null, lease_until = null where id = p_id;
    return null;
  end if;
  if not found or j.status <> 'queued' then return null; end if;
  select * into s from blood_push_private.subscriptions where id = j.subscription_id;
  select * into a from blood_mail_private.alerts where id = j.alert_id;
  select * into r from public.blood_requests where id = a.request_id for update;
  if s.id is null or r.id is null or
    (a.kind = 'new_request' and (r.status <> 'active' or r.expires_at <= now()
      or (r.needed_by is not null and r.needed_by <= now())
      or (select count(*) from public.request_responses where request_id = r.id and status = 'accepted') >= r.units_needed
      or not exists(select 1 from public.donors d where d.profile_id = s.owner_id and d.available
        and d.city_id = r.city_id and d.blood_group = r.blood_group
        and (d.available_from is null or d.available_from <= current_date))
      or exists(select 1 from public.request_responses where request_id = r.id and donor_id = s.owner_id and status = 'accepted')))
    or (a.kind = 'updated' and (r.status <> 'active' or r.expires_at <= now()
      or (r.needed_by is not null and r.needed_by <= now())
      or not exists (select 1 from public.request_responses x where x.id = a.response_id
        and x.request_id = r.id and x.donor_id = s.owner_id and x.status = 'accepted')))
    or (a.kind in ('accepted','withdrawn') and (r.requester_id <> s.owner_id or not exists
      (select 1 from public.request_responses x where x.id = a.response_id and x.status::text = a.kind)))
    or (a.kind in ('cancelled','fulfilled','expired') and r.status::text <> a.kind) then
    update blood_push_private.jobs set status = 'failed' where id = p_id;
    return null;
  end if;
  update blood_push_private.jobs set status = 'leased', lease_token = token, lease_until = now() + interval '2 minutes' where id = p_id;
  return jsonb_build_object('token', token, 'endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth),
    'eventId', a.id, 'kind', a.kind);
end;
$$;
revoke all on function public.claim_blood_email(uuid), public.claim_blood_push(uuid) from public, anon, authenticated;
grant execute on function public.claim_blood_email(uuid), public.claim_blood_push(uuid) to service_role;
