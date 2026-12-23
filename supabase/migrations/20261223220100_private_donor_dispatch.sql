-- #89: private storage. The browser can only manage its own approximate pin via RPC.
create schema blood_private;
revoke all on schema blood_private from public, anon, authenticated;
grant usage on schema blood_private to service_role;

create table blood_private.donor_area_pins (
  donor_id uuid primary key references public.donors(profile_id) on delete cascade,
  city_id smallint not null references public.cities(id),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  confirmed_at timestamptz not null default now()
);

create table blood_private.dispatch_progress (
  request_id uuid primary key references public.blood_requests(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  version bigint not null default 0 check (version >= 0),
  lease_token uuid,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  check ((lease_token is null) = (lease_until is null))
);

create table blood_private.dispatch_jobs (
  request_id uuid not null references public.blood_requests(id) on delete cascade,
  donor_id uuid not null references public.donors(profile_id) on delete cascade,
  channel text not null check (channel = 'email'),
  status text not null default 'queued' check (status in ('queued', 'leased', 'accepted', 'skipped', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  lease_until timestamptz,
  provider_accepted_at timestamptz,
  primary key (request_id, donor_id, channel),
  check ((lease_token is null) = (lease_until is null)),
  check ((status = 'leased') = (lease_token is not null)),
  check ((status = 'accepted') = (provider_accepted_at is not null))
);

alter table blood_private.donor_area_pins enable row level security;
alter table blood_private.dispatch_progress enable row level security;
alter table blood_private.dispatch_jobs enable row level security;
revoke all on all tables in schema blood_private from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema blood_private to service_role;

-- Round to roughly kilometre-scale precision. The user must confirm a public area landmark.
create function public.set_my_donor_area_pin(p_lat double precision, p_lng double precision, p_confirmed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  donor_city smallint;
begin
  select d.city_id into donor_city from public.donors d
  join public.cities c on c.id = d.city_id and c.is_active and c.name = 'Karachi'
  where d.profile_id = caller for update of d;
  if caller is null or donor_city is null then
    raise exception 'A supported donor profile is required.' using errcode = '42501';
  end if;
  if p_lat is null and p_lng is null and p_confirmed is false then
    delete from blood_private.donor_area_pins where donor_id = caller;
    return;
  end if;
  if p_confirmed is distinct from true or p_lat is null or p_lng is null
     or not (p_lat between -90 and 90 and p_lng between -180 and 180) then
    raise exception 'Confirm a valid approximate area pin.' using errcode = '23514';
  end if;
  insert into blood_private.donor_area_pins (donor_id, city_id, latitude, longitude, confirmed_at)
  values (caller, donor_city, round(p_lat::numeric, 2)::double precision,
    round(p_lng::numeric, 2)::double precision, now())
  on conflict (donor_id) do update set city_id = excluded.city_id, latitude = excluded.latitude,
    longitude = excluded.longitude, confirmed_at = excluded.confirmed_at;
end;
$$;
revoke all on function public.set_my_donor_area_pin(double precision, double precision, boolean) from public, anon;
grant execute on function public.set_my_donor_area_pin(double precision, double precision, boolean) to authenticated;

create function public.get_my_donor_area_pin()
returns table (latitude double precision, longitude double precision)
language sql stable security definer set search_path = '' as $$
  select p.latitude, p.longitude from blood_private.donor_area_pins p
  join public.donors d on d.profile_id = p.donor_id and d.city_id = p.city_id
  where p.donor_id = (select auth.uid());
$$;
revoke all on function public.get_my_donor_area_pin() from public, anon;
grant execute on function public.get_my_donor_area_pin() to authenticated;

-- Changing the donor's city or area invalidates the previously confirmed landmark.
create function blood_private.invalidate_donor_area_pin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.city_id is distinct from new.city_id or old.area is distinct from new.area then
    delete from blood_private.donor_area_pins where donor_id = new.profile_id;
  end if;
  return new;
end;
$$;
revoke all on function blood_private.invalidate_donor_area_pin() from public, anon, authenticated;
create trigger invalidate_donor_area_pin after update of city_id, area on public.donors
  for each row execute function blood_private.invalidate_donor_area_pin();

-- Worker-only storage operations. A lease is not permission to send. The worker
-- must recheck quiet hours, quotas and provider allowance immediately before delivery.
create function public.claim_dispatch_job(p_request uuid, p_donor uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.blood_requests%rowtype;
  token uuid := gen_random_uuid();
  claimed uuid;
begin
  select * into r from public.blood_requests where id = p_request for update;
  if not found or r.status <> 'active' or not r.hospital_pin_confirmed or r.expires_at <= now()
     or (r.needed_by is not null and r.needed_by <= now()) then return null; end if;
  if (select count(*) from public.request_responses where request_id = p_request and status = 'accepted') >= r.units_needed then
    return null;
  end if;
  if exists (select 1 from public.request_responses where request_id = p_request and donor_id = p_donor and status = 'accepted') then
    return null;
  end if;
  if not exists (select 1 from public.donors d join public.cities c on c.id = d.city_id
    where d.profile_id = p_donor and d.profile_id <> r.requester_id and d.city_id = r.city_id
      and d.blood_group = r.blood_group and d.available and d.notify_email
      and (d.available_from is null or d.available_from <= current_date) and c.is_active and c.name = 'Karachi') then
    return null;
  end if;
  -- A crashed worker must not leave an exhausted lease blocking the queue forever.
  update blood_private.dispatch_jobs set status = 'failed', lease_token = null, lease_until = null
  where request_id = p_request and donor_id = p_donor and channel = 'email'
    and status = 'leased' and lease_until <= now() and attempts >= 3;
  insert into blood_private.dispatch_jobs as j
    (request_id, donor_id, channel, status, attempts, lease_token, lease_until)
  values (p_request, p_donor, 'email', 'leased', 1, token, now() + interval '2 minutes')
  on conflict (request_id, donor_id, channel) do update
    set status = 'leased', attempts = j.attempts + 1, lease_token = token, lease_until = now() + interval '2 minutes'
    where (j.status = 'queued' or (j.status = 'leased' and j.lease_until <= now())) and j.attempts < 3
  returning lease_token into claimed;
  return claimed;
end;
$$;

create function public.finish_dispatch_job(p_request uuid, p_donor uuid, p_token uuid, p_outcome text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_outcome not in ('accepted', 'skipped', 'failed') or p_outcome is null then
    raise exception 'Invalid job outcome.' using errcode = '23514';
  end if;
  update blood_private.dispatch_jobs set status = p_outcome, lease_token = null, lease_until = null,
    provider_accepted_at = case when p_outcome = 'accepted' then now() else null end
  where request_id = p_request and donor_id = p_donor and channel = 'email'
    and status = 'leased' and lease_token = p_token;
  return found;
end;
$$;

create function public.read_dispatch_progress(p_request uuid)
returns table (state jsonb, version bigint) language sql stable security definer set search_path = '' as $$
  select p.state, p.version from blood_private.dispatch_progress p where p.request_id = p_request;
$$;

-- Compare-and-swap prevents two workers from overwriting each other's cursor.
create function public.save_dispatch_progress(p_request uuid, p_expected bigint, p_state jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare saved bigint;
begin
  if p_expected is null then
    insert into blood_private.dispatch_progress (request_id, state) values (p_request, p_state)
    on conflict (request_id) do nothing returning version into saved;
  else
    update blood_private.dispatch_progress set state = p_state, version = version + 1, updated_at = now()
    where request_id = p_request and version = p_expected returning version into saved;
  end if;
  return saved;
end;
$$;

revoke all on function public.claim_dispatch_job(uuid, uuid), public.finish_dispatch_job(uuid, uuid, uuid, text),
  public.read_dispatch_progress(uuid), public.save_dispatch_progress(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.claim_dispatch_job(uuid, uuid), public.finish_dispatch_job(uuid, uuid, uuid, text),
  public.read_dispatch_progress(uuid), public.save_dispatch_progress(uuid, bigint, jsonb) to service_role;

-- Minimal server-only snapshots. No donor email, phone or patient fields are returned.
create function public.dispatch_request_snapshot(p_request uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'ownerId', r.requester_id, 'cityId', r.city_id, 'bloodGroup', r.blood_group,
    'status', r.status, 'units', r.units_needed, 'supportedCity', c.is_active and c.name = 'Karachi',
    'locationConfirmed', r.hospital_pin_confirmed and r.hospital_latitude is not null and r.hospital_longitude is not null,
    'latitude', r.hospital_latitude, 'longitude', r.hospital_longitude,
    'expiresAt', extract(epoch from r.expires_at) * 1000,
    'neededBy', extract(epoch from r.needed_by) * 1000,
    'activeAcceptances', (select count(*) from public.request_responses x where x.request_id = r.id and x.status = 'accepted'))
  from public.blood_requests r join public.cities c on c.id = r.city_id where r.id = p_request;
$$;

create function public.dispatch_candidate_page(p_request uuid, p_after uuid, p_limit integer)
returns table (donor_id uuid, city_id smallint, blood_group public.blood_group, last_donation_date date,
  latitude double precision, longitude double precision)
language sql stable security definer set search_path = '' as $$
  select d.profile_id, d.city_id, d.blood_group, d.last_donation_date, p.latitude, p.longitude
  from public.blood_requests r join public.cities c on c.id = r.city_id and c.is_active and c.name = 'Karachi'
  join public.donors d on d.city_id = r.city_id and d.blood_group = r.blood_group
  left join blood_private.donor_area_pins p on p.donor_id = d.profile_id and p.city_id = d.city_id
  where r.id = p_request and r.status = 'active' and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now()) and d.profile_id <> r.requester_id
    and d.available and d.notify_email and (d.available_from is null or d.available_from <= current_date)
    and (p_after is null or d.profile_id > p_after)
    and not exists (select 1 from public.request_responses x where x.request_id = r.id and x.donor_id = d.profile_id and x.status = 'accepted')
  order by d.profile_id limit greatest(1, least(coalesce(p_limit, 200), 200));
$$;

create function public.read_dispatch_job(p_request uuid, p_donor uuid)
returns table (status text, accepted_at timestamptz) language sql stable security definer set search_path = '' as $$
  select j.status, j.provider_accepted_at from blood_private.dispatch_jobs j
  where j.request_id = p_request and j.donor_id = p_donor and j.channel = 'email';
$$;

revoke all on function public.dispatch_request_snapshot(uuid), public.dispatch_candidate_page(uuid, uuid, integer),
  public.read_dispatch_job(uuid, uuid) from public, anon, authenticated;
grant execute on function public.dispatch_request_snapshot(uuid), public.dispatch_candidate_page(uuid, uuid, integer),
  public.read_dispatch_job(uuid, uuid) to service_role;
