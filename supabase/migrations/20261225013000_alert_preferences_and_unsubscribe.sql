-- Donor quiet hours, requester-only email contract, and token-based unsubscribe (#35).

alter table public.donors
  add column quiet_hours_enabled boolean not null default false,
  add column quiet_hours_start time not null default '22:00:00'::time,
  add column quiet_hours_end time not null default '07:00:00'::time,
  add constraint donors_quiet_hours_distinct check (quiet_hours_start <> quiet_hours_end);

alter table blood_mail_private.alerts
  drop constraint if exists alerts_reason_check,
  add constraint alerts_reason_check check (
    reason in (
      'provider_accepted',
      'provider_rejected',
      'delivery_unknown',
      'invalid_event',
      'stale',
      'preference',
      'quiet_hours',
      'quota'
    )
  );

create table blood_mail_private.unsubscribe_tokens (
  recipient_id uuid primary key references public.profiles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table blood_mail_private.unsubscribe_tokens enable row level security;
revoke all on blood_mail_private.unsubscribe_tokens from public, anon, authenticated, service_role;

create or replace function blood_mail_private.is_in_quiet_hours(
  p_enabled boolean,
  p_start time,
  p_end time,
  p_now timestamptz default now()
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_enabled, false)
    and p_start is not null
    and p_end is not null
    and p_start <> p_end
    and (
      case
        when p_start < p_end then
          (p_now at time zone 'Asia/Karachi')::time >= p_start
          and (p_now at time zone 'Asia/Karachi')::time < p_end
        else
          (p_now at time zone 'Asia/Karachi')::time >= p_start
          or (p_now at time zone 'Asia/Karachi')::time < p_end
      end
    );
$$;
revoke all on function blood_mail_private.is_in_quiet_hours(boolean, time, time, timestamptz)
  from public, anon, authenticated, service_role;

-- Recheck consent, quiet hours, access, expiry and rolling quota immediately before delivery.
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

-- One-click unsubscribe without login. Only disables notify_email for the token's recipient.
create function public.unsubscribe_from_email_alerts(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_recipient uuid;
begin
  if p_token is null then return false; end if;
  select recipient_id into v_recipient
  from blood_mail_private.unsubscribe_tokens
  where token = p_token;
  if not found then return false; end if;
  update public.donors set notify_email = false where profile_id = v_recipient;
  return found;
end;
$$;
revoke all on function public.unsubscribe_from_email_alerts(uuid) from public;
grant execute on function public.unsubscribe_from_email_alerts(uuid) to anon, authenticated;
