create schema blood_push_private;
revoke all on schema blood_push_private from public, anon, authenticated, service_role;
create table blood_push_private.subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table blood_push_private.subscriptions enable row level security;
create table blood_push_private.jobs (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references blood_mail_private.alerts(id) on delete cascade,
  subscription_id uuid not null references blood_push_private.subscriptions(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','leased','accepted','failed')),
  lease_token uuid,
  lease_until timestamptz,
  accepted_at timestamptz,
  unique (alert_id, subscription_id)
);
alter table blood_push_private.jobs enable row level security;
revoke all on all tables in schema blood_push_private from public, anon, authenticated, service_role;

create function public.save_my_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null or p_endpoint is null or length(p_endpoint) > 2048
    or p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$'
    or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87}$'
    or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Invalid push subscription.' using errcode = '22023';
  end if;
  insert into blood_push_private.subscriptions(owner_id, endpoint, p256dh, auth)
    values(caller, p_endpoint, p_p256dh, p_auth)
  on conflict(endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth
    where blood_push_private.subscriptions.owner_id = caller;
  if not found then raise exception 'Subscription belongs to another account.' using errcode = '42501'; end if;
end;
$$;
create function public.remove_my_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from blood_push_private.subscriptions where owner_id = (select auth.uid()) and endpoint = p_endpoint;
$$;
create function public.has_my_push_subscription(p_endpoint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from blood_push_private.subscriptions where owner_id = (select auth.uid()) and endpoint = p_endpoint);
$$;
revoke all on function public.save_my_push_subscription(text,text,text), public.remove_my_push_subscription(text),
  public.has_my_push_subscription(text) from public, anon;
grant execute on function public.save_my_push_subscription(text,text,text), public.remove_my_push_subscription(text),
  public.has_my_push_subscription(text) to authenticated;

create function blood_push_private.queue_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into blood_push_private.jobs(alert_id, subscription_id)
    select new.id, s.id from blood_push_private.subscriptions s where s.owner_id = new.recipient_id
    on conflict do nothing;
  return new;
exception when others then return new;
end;
$$;
create trigger queue_push_after_alert after insert on blood_mail_private.alerts
  for each row execute function blood_push_private.queue_push();
revoke all on function blood_push_private.queue_push() from public, anon, authenticated, service_role;

-- A lease returns credentials only to the trusted sender. Expired leases are
-- marked failed to avoid sending twice after an ambiguous network outcome.
create function public.claim_blood_push(p_id uuid)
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
create function public.list_blood_push_work()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from blood_push_private.jobs where status = 'queued' or (status = 'leased' and lease_until <= now())
  order by id limit 50;
$$;
create function public.finish_blood_push(p_id uuid, p_token uuid, p_accepted boolean, p_gone boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare sub_id uuid;
begin
  update blood_push_private.jobs set status = case when p_accepted then 'accepted' else 'failed' end,
    lease_token = null, lease_until = null, accepted_at = case when p_accepted then now() else null end where id = p_id and status = 'leased' and lease_token = p_token
    returning subscription_id into sub_id;
  if not found then return false; end if;
  if p_gone then delete from blood_push_private.subscriptions where id = sub_id; end if;
  return true;
end;
$$;
revoke all on function public.claim_blood_push(uuid), public.list_blood_push_work(),
  public.finish_blood_push(uuid,uuid,boolean,boolean) from public, anon, authenticated;
grant execute on function public.claim_blood_push(uuid), public.list_blood_push_work(),
  public.finish_blood_push(uuid,uuid,boolean,boolean) to service_role;

-- Include push-only subscribers in the existing staged dispatch. Email claims still enforce email consent.
create or replace function public.queue_new_request_email(p_request uuid, p_donor uuid)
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
    and d.available and (d.notify_email or exists (select 1 from blood_push_private.subscriptions s where s.owner_id = d.profile_id)) and (d.available_from is null or d.available_from <= current_date)
    and not exists (select 1 from public.request_responses x where x.request_id = r.id and x.donor_id = d.profile_id and x.status = 'accepted')
  on conflict (request_id, recipient_id, kind, event_key) do nothing returning id into result;
  if result is null then
    select id into result from blood_mail_private.alerts where request_id = p_request
      and recipient_id = p_donor and kind = 'new_request' and event_key = p_request;
  end if;
  return result;
end;
$$;
create or replace function blood_private.dispatch_email_batch(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.blood_requests%rowtype;
  previous uuid[];
  pending boolean;
  first_sent timestamptz;
  push_pending boolean;
  push_sent timestamptz;
  ids uuid[] := '{}';
  candidate record;
  alert_id uuid;
begin
  select * into r from public.blood_requests where id = p_request for update skip locked;
  if not found or r.status <> 'active' or r.expires_at <= now()
    or (r.needed_by is not null and r.needed_by <= now()) or not r.hospital_pin_confirmed
    or r.hospital_latitude is null or r.hospital_longitude is null then return; end if;
  if not exists (select 1 from public.cities where id = r.city_id and is_active and name = 'Karachi')
    or (select count(*) from public.request_responses where request_id = r.id and status = 'accepted') >= r.units_needed
    then return; end if;
  select alert_ids into previous from blood_private.dispatch_batches where request_id = r.id;
  if previous is not null then
    select bool_or(status in ('queued', 'leased') or (status = 'failed' and retryable)),
      min(accepted_at) into pending, first_sent from blood_mail_private.alerts where id = any(previous);
    select bool_or(j.status in ('queued','leased')), min(j.accepted_at) into push_pending, push_sent
    from blood_push_private.jobs j where j.alert_id = any(previous);
    pending := coalesce(pending, false) or coalesce(push_pending, false);
    first_sent := least(first_sent, push_sent);
    if coalesce(pending, false) or (first_sent is not null and first_sent + interval '60 seconds' > now()) then return; end if;
  end if;
  -- Choose the first remaining distance/history group. Unpinned donors enter the final city group.
  for candidate in
    with eligible as (
      select d.profile_id, d.never_donated, d.last_donation_date,
        case when p.donor_id is null then null else
          6371 * acos(least(1.0, greatest(-1.0,
            sin(radians(r.hospital_latitude)) * sin(radians(p.latitude)) +
            cos(radians(r.hospital_latitude)) * cos(radians(p.latitude)) *
            cos(radians(p.longitude - r.hospital_longitude))))) end as distance
      from public.donors d left join blood_private.donor_area_pins p
        on p.donor_id = d.profile_id and p.city_id = d.city_id
      where d.city_id = r.city_id and d.blood_group = r.blood_group and d.profile_id <> r.requester_id
        and d.available and (d.notify_email or exists (select 1 from blood_push_private.subscriptions s where s.owner_id = d.profile_id)) and (d.available_from is null or d.available_from <= current_date)
        and not exists (select 1 from public.request_responses x where x.request_id = r.id
          and x.donor_id = d.profile_id and x.status = 'accepted')
        and not exists (select 1 from blood_mail_private.alerts a where a.request_id = r.id
          and a.recipient_id = d.profile_id and a.kind = 'new_request')
    ), ranked as (
      select *, case when distance <= 5 then 0 when distance <= 10 then 1 when distance <= 20 then 2 else 3 end as area_rank,
        case when never_donated is true then 0 when last_donation_date is not null then 1 else 2 end as history_rank,
        last_donation_date as date_rank from eligible
    )
    select profile_id, area_rank, history_rank, date_rank from ranked
    where (area_rank, history_rank, coalesce(date_rank, '9999-12-31'::date)) =
      (select area_rank, history_rank, coalesce(date_rank, '9999-12-31'::date) from ranked
       order by area_rank, history_rank, date_rank nulls last limit 1)
    order by profile_id
  loop
    alert_id := public.queue_new_request_email(r.id, candidate.profile_id);
    if alert_id is not null then ids := array_append(ids, alert_id); end if;
  end loop;
  if cardinality(ids) > 0 then
    insert into blood_private.dispatch_batches(request_id, alert_ids) values (r.id, ids)
    on conflict (request_id) do update set alert_ids = excluded.alert_ids;
  end if;
end;
$$;
create or replace function blood_mail_private.wake_email_worker()
returns boolean language plpgsql security definer set search_path = '' as $$
declare worker_token text; signed_at text; gateway_jwt text;
begin
  if not exists (select 1 from blood_mail_private.alerts where status = 'queued'
    or (status = 'failed' and retryable and attempts < 2)
    or (status = 'leased' and lease_until <= now())) and not exists (select 1 from blood_push_private.jobs where status = 'queued' or (status = 'leased' and lease_until <= now())) then return false; end if;
  select token into worker_token from blood_mail_private.worker_key where singleton;
  select decrypted_secret into gateway_jwt from vault.decrypted_secrets where name = 'blood_email_gateway_jwt';
  if worker_token is null or nullif(gateway_jwt, '') is null then return false; end if;
  signed_at := floor(extract(epoch from now()))::bigint::text;
  perform net.http_post(
    url := 'https://rxofiaejsqchywueziwr.supabase.co/functions/v1/send-blood-email',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || gateway_jwt,
      'x-blood-worker-time', signed_at,
      'x-blood-worker-signature', blood_mail_private.sign_email_wakeup(worker_token, signed_at)),
    body := '{}'::jsonb, timeout_milliseconds := 5000);
  return true;
end;
$$;
