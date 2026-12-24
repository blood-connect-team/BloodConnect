-- Private email outbox. Only the trusted backend may enqueue or claim new-request alerts.
create schema blood_mail_private;
revoke all on schema blood_mail_private from public, anon, authenticated, service_role;

create table blood_mail_private.alerts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.blood_requests(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('new_request', 'accepted', 'withdrawn', 'cancelled', 'fulfilled', 'expired')),
  event_key uuid not null,
  response_id uuid references public.request_responses(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'leased', 'accepted', 'failed', 'skipped')),
  reason text check (reason in ('provider_accepted', 'provider_rejected', 'delivery_unknown', 'invalid_event', 'stale', 'preference', 'quota')),
  attempts integer not null default 0 check (attempts between 0 and 2),
  retryable boolean not null default false,
  lease_token uuid,
  lease_until timestamptz,
  reserved_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, recipient_id, kind, event_key),
  check ((lease_token is null) = (lease_until is null)),
  check ((status = 'leased') = (lease_token is not null and lease_until is not null)),
  check ((status = 'accepted') = (accepted_at is not null))
);
create index alerts_work_idx on blood_mail_private.alerts (status, created_at);
create index alerts_quota_idx on blood_mail_private.alerts (recipient_id, kind, reserved_at);
alter table blood_mail_private.alerts enable row level security;
revoke all on blood_mail_private.alerts from public, anon, authenticated, service_role;

-- The staged dispatcher calls this only when a donor's tier opens. Repeated calls are safe.
create function public.queue_new_request_email(p_request uuid, p_donor uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  insert into blood_mail_private.alerts (request_id, recipient_id, kind, event_key)
  select r.id, d.profile_id, 'new_request', r.id
  from public.blood_requests r join public.donors d on d.profile_id = p_donor
  join public.cities c on c.id = r.city_id
  where r.id = p_request and r.requester_id <> d.profile_id
    and r.status = 'active' and r.expires_at > now() and (r.needed_by is null or r.needed_by > now())
    and c.is_active and c.name = 'Karachi' and d.city_id = r.city_id and d.blood_group = r.blood_group
    and d.available and d.notify_email and (d.available_from is null or d.available_from <= current_date)
    and not exists (select 1 from public.request_responses x where x.request_id = r.id and x.donor_id = d.profile_id and x.status = 'accepted')
  on conflict (request_id, recipient_id, kind, event_key) do nothing returning id into result;
  if result is null then
    select id into result from blood_mail_private.alerts where request_id = p_request
      and recipient_id = p_donor and kind = 'new_request' and event_key = p_request;
  end if;
  return result;
end;
$$;

-- Status events are written with the action. External delivery happens later.
create function blood_mail_private.response_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status then return new; end if;
  if new.status in ('accepted', 'withdrawn') then
    insert into blood_mail_private.alerts (request_id, recipient_id, kind, event_key, response_id)
    select new.request_id, r.requester_id, new.status::text, gen_random_uuid(), new.id
    from public.blood_requests r where r.id = new.request_id;
  end if;
  return new;
end;
$$;
create trigger queue_response_email after insert or update of status on public.request_responses
  for each row execute function blood_mail_private.response_event();

create function blood_mail_private.request_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = new.status or new.status not in ('cancelled', 'fulfilled', 'expired') then return new; end if;
  insert into blood_mail_private.alerts (request_id, recipient_id, kind, event_key, response_id)
  select new.id, x.donor_id, new.status::text, new.id, x.id
  from public.request_responses x where x.request_id = new.id and x.status = 'accepted'
  on conflict (request_id, recipient_id, kind, event_key) do nothing;
  return new;
end;
$$;
create trigger queue_request_status_email after update of status on public.blood_requests
  for each row execute function blood_mail_private.request_event();

-- Recheck consent, access, expiry and rolling quota immediately before delivery.
create function public.claim_blood_email(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a blood_mail_private.alerts%rowtype;
  r public.blood_requests%rowtype;
  d public.donors%rowtype;
  address text;
  token uuid := gen_random_uuid();
  valid boolean := false;
  count_recent integer;
begin
  select * into a from blood_mail_private.alerts where id = p_id for update;
  if not found then return null; end if;
  if a.status = 'leased' and a.lease_until <= now() then
    update blood_mail_private.alerts set status = 'failed', reason = 'delivery_unknown', retryable = false,
      lease_token = null, lease_until = null where id = p_id;
    return null;
  end if;
  if not (a.status = 'queued' or (a.status = 'failed' and a.retryable and a.attempts < 2)) then return null; end if;
  select * into r from public.blood_requests where id = a.request_id for update;
  select * into d from public.donors where profile_id = a.recipient_id;
  select u.email into address from auth.users u where u.id = a.recipient_id and u.email_confirmed_at is not null;
  if address is null or (d.profile_id is not null and not d.notify_email) then
    update blood_mail_private.alerts set status = 'skipped', reason = 'preference', retryable = false where id = p_id;
    return null;
  end if;
  if a.kind = 'new_request' then
    valid := r.status = 'active' and r.expires_at > now() and (r.needed_by is null or r.needed_by > now())
      and d.profile_id is not null and d.available and d.notify_email and d.city_id = r.city_id
      and d.blood_group = r.blood_group and (d.available_from is null or d.available_from <= current_date)
      and exists (select 1 from public.cities c where c.id = r.city_id and c.is_active and c.name = 'Karachi')
      and (select count(*) from public.request_responses x where x.request_id = r.id and x.status = 'accepted') < r.units_needed
      and not exists (select 1 from public.request_responses x where x.request_id = r.id and x.donor_id = a.recipient_id and x.status = 'accepted');
  elsif a.kind in ('accepted', 'withdrawn') then
    valid := r.requester_id = a.recipient_id and exists (select 1 from public.request_responses x
      where x.id = a.response_id and x.request_id = r.id and x.status::text = a.kind);
  else
    valid := r.status::text = a.kind and exists (select 1 from public.request_responses x
      where x.id = a.response_id and x.request_id = r.id and x.donor_id = a.recipient_id);
  end if;
  if valid is distinct from true then
    update blood_mail_private.alerts set status = 'skipped', reason = 'stale', retryable = false where id = p_id;
    return null;
  end if;
  if a.kind = 'new_request' then
    perform pg_advisory_xact_lock(hashtextextended(a.recipient_id::text, 0));
    select count(*) into count_recent from blood_mail_private.alerts q
    where q.recipient_id = a.recipient_id and q.kind = 'new_request' and q.id <> a.id
      and q.reserved_at > now() - interval '24 hours'
      and (q.status in ('leased', 'accepted') or q.reason = 'delivery_unknown');
    if count_recent >= 3 then
      update blood_mail_private.alerts set status = 'skipped', reason = 'quota', retryable = false where id = p_id;
      return null;
    end if;
  end if;
  update blood_mail_private.alerts set status = 'leased', attempts = attempts + 1, retryable = false,
    reason = null, lease_token = token, lease_until = now() + interval '2 minutes', reserved_at = now()
    where id = p_id;
  return jsonb_build_object('token', token, 'address', address, 'event', jsonb_build_object(
    'type', a.kind, 'requestId', r.id, 'bloodGroup', r.blood_group, 'urgency', r.urgency, 'hospital', r.hospital_name));
end;
$$;

create function public.finish_blood_email(p_id uuid, p_token uuid, p_status text, p_reason text, p_retryable boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not ((p_status = 'accepted' and p_reason = 'provider_accepted' and not p_retryable)
    or (p_status = 'failed' and p_reason in ('provider_rejected', 'delivery_unknown', 'invalid_event')
      and (not p_retryable or p_reason = 'provider_rejected'))) or p_status is null or p_reason is null or p_retryable is null then
    raise exception 'Invalid delivery outcome.' using errcode = '23514';
  end if;
  update blood_mail_private.alerts set status = p_status, reason = p_reason, retryable = p_retryable and attempts < 2,
    accepted_at = case when p_status = 'accepted' then now() else null end, lease_token = null, lease_until = null
    where id = p_id and status = 'leased' and lease_token = p_token;
  return found;
end;
$$;

create function public.list_blood_email_work(p_limit integer)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from blood_mail_private.alerts
  where status = 'queued' or (status = 'failed' and retryable and attempts < 2)
    or (status = 'leased' and lease_until <= now())
  order by created_at, id limit greatest(1, least(coalesce(p_limit, 100), 200));
$$;

revoke all on all functions in schema blood_mail_private from public, anon, authenticated, service_role;
revoke all on function public.queue_new_request_email(uuid, uuid), public.claim_blood_email(uuid),
  public.finish_blood_email(uuid, uuid, text, text, boolean), public.list_blood_email_work(integer) from public, anon, authenticated;
grant execute on function public.queue_new_request_email(uuid, uuid), public.claim_blood_email(uuid),
  public.finish_blood_email(uuid, uuid, text, text, boolean), public.list_blood_email_work(integer) to service_role;
