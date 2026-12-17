-- Bounded matching/acceptance demo (#113); dispatch and response events remain #23/#26.
create or replace function public.can_respond_to_request(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blood_requests r
    join public.donors d on d.profile_id = (select auth.uid())
      and d.blood_group = r.blood_group and d.city_id = r.city_id
    join public.cities c on c.id = r.city_id
    where r.id = p_request_id and r.requester_id <> d.profile_id
      and c.is_active and c.name = 'Karachi'
      and d.available and (d.available_from is null or d.available_from <= current_date)
      and r.status = 'active' and r.expires_at > now()
      and (r.needed_by is null or r.needed_by > now())
  );
$$;
revoke all on function public.can_respond_to_request(uuid) from public, anon;
grant execute on function public.can_respond_to_request(uuid) to authenticated;

-- Serialize acceptance with request cancellation. The helper uses the caller's uid.
create function public.validate_donor_response()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.blood_requests where id = new.request_id for update;
  if new.donor_id <> (select auth.uid())
     or new.status not in ('accepted', 'withdrawn')
     or (tg_op = 'INSERT' and new.status <> 'accepted')
     or (new.status = 'accepted' and not public.can_respond_to_request(new.request_id)) then
    raise exception 'This request is no longer available for you to accept.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_donor_response() from public, anon, authenticated;
create trigger validate_donor_response before insert or update on public.request_responses
  for each row execute function public.validate_donor_response();

-- A final request must not reopen and restore old contact access.
create function public.prevent_request_reopening()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'active' and new.status = 'active' then
    raise exception 'A finished request cannot be reopened.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_request_reopening() from public, anon, authenticated;
create trigger prevent_request_reopening before update of status on public.blood_requests
  for each row execute function public.prevent_request_reopening();

drop function public.get_active_requests_for_me();
create function public.get_active_requests_for_me()
returns table (
  id uuid, blood_group public.blood_group, units_needed smallint, city text,
  hospital_name text, urgency public.urgency_level, needed_by timestamptz,
  expires_at timestamptz, created_at timestamptz, my_response public.response_status, notes text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.blood_group, r.units_needed, c.name, r.hospital_name, r.urgency,
    r.needed_by, least(r.expires_at, coalesce(r.needed_by, r.expires_at)), r.created_at, resp.status, r.notes
  from public.donors d
  join public.blood_requests r on r.requester_id <> d.profile_id
  join public.cities c on c.id = r.city_id
  left join public.request_responses resp on resp.request_id = r.id and resp.donor_id = d.profile_id
  where d.profile_id = (select auth.uid())
    and r.status = 'active' and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now())
    and (resp.status = 'accepted' or (
      c.is_active and c.name = 'Karachi' and r.city_id = d.city_id and r.blood_group = d.blood_group
      and d.available and (d.available_from is null or d.available_from <= current_date)
    ))
  order by case r.urgency when 'critical' then 0 when 'high' then 1 else 2 end, r.created_at desc, r.id;
$$;
revoke all on function public.get_active_requests_for_me() from public, anon;
grant execute on function public.get_active_requests_for_me() to authenticated;

create or replace function public.get_request_contacts(p_request_id uuid)
returns table (party text, full_name text, phone text, hospital_name text)
language sql stable security definer set search_path = '' as $$
  select 'donor'::text, p.full_name, p.phone::text, null::text
  from public.blood_requests r
  join public.request_responses resp on resp.request_id = r.id and resp.status = 'accepted'
  join public.profiles p on p.id = resp.donor_id
  where r.id = p_request_id and r.requester_id = (select auth.uid())
    and r.status = 'active' and r.expires_at > now() and (r.needed_by is null or r.needed_by > now())
  union all
  select 'requester'::text, p.full_name, r.contact_phone::text, r.hospital_name
  from public.blood_requests r
  join public.request_responses resp on resp.request_id = r.id
    and resp.donor_id = (select auth.uid()) and resp.status = 'accepted'
  join public.profiles p on p.id = r.requester_id
  where r.id = p_request_id and r.status = 'active' and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now());
$$;
revoke all on function public.get_request_contacts(uuid) from public, anon;
grant execute on function public.get_request_contacts(uuid) to authenticated;
