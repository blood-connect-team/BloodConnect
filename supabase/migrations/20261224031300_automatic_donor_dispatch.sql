-- Private scheduler state. The existing email outbox owns delivery and quotas.
create table blood_mail_private.worker_key (
  singleton boolean primary key default true check (singleton),
  token text not null check (token ~ '^[a-f0-9]{64}$')
);
alter table blood_mail_private.worker_key enable row level security;
revoke all on blood_mail_private.worker_key from public, anon, authenticated, service_role;
insert into blood_mail_private.worker_key(token) values (encode(extensions.gen_random_bytes(32), 'hex'));

-- Only the Edge runtime's service role can read the signing key.
create function public.get_blood_worker_token()
returns text language sql stable security definer set search_path = '' as $$
  select token from blood_mail_private.worker_key where singleton;
$$;
revoke all on function public.get_blood_worker_token() from public, anon, authenticated;
grant execute on function public.get_blood_worker_token() to service_role;

-- The public staging anon JWT passes the gateway. The worker also checks a short-lived HMAC.
create or replace function blood_mail_private.wake_email_worker()
returns boolean language plpgsql security definer set search_path = '' as $$
declare worker_token text; signed_at text; gateway_jwt text;
begin
  if not exists (select 1 from blood_mail_private.alerts where status = 'queued'
    or (status = 'failed' and retryable and attempts < 2)
    or (status = 'leased' and lease_until <= now())) then return false; end if;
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
alter table public.donors add column never_donated boolean;
alter table public.donors add constraint donor_history_consistent
  check (never_donated is distinct from true or last_donation_date is null);

create table blood_private.dispatch_batches (
  request_id uuid primary key references public.blood_requests(id) on delete cascade,
  alert_ids uuid[] not null
);
alter table blood_private.dispatch_batches enable row level security;
revoke all on blood_private.dispatch_batches from public, anon, authenticated;

create function blood_private.dispatch_email_batch(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.blood_requests%rowtype;
  previous uuid[];
  pending boolean;
  first_sent timestamptz;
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
        and d.available and d.notify_email and (d.available_from is null or d.available_from <= current_date)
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

create function blood_private.dispatch_email_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.blood_requests where status = 'active' and expires_at > now()
    and (needed_by is null or needed_by > now()) order by created_at loop
    begin
      perform blood_private.dispatch_email_batch(r.id);
    exception when others then
      -- One request must not prevent other requests from being processed.
      null;
    end;
  end loop;
end;
$$;
create function blood_private.dispatch_new_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform blood_private.dispatch_email_batch(new.id);
  return new;
exception when others then
  return new;
end;
$$;
create trigger dispatch_new_request after insert on public.blood_requests
  for each row execute function blood_private.dispatch_new_request();
revoke all on function blood_private.dispatch_email_batch(uuid), blood_private.dispatch_email_tick()
  from public, anon, authenticated, service_role;
revoke all on function blood_private.dispatch_new_request() from public, anon, authenticated, service_role;
select cron.schedule('blood-donor-dispatch', '* * * * *', 'select blood_private.dispatch_email_tick()');
