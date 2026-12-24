-- Add blood component selection to blood requests without changing matching (#50).

create type public.blood_component as enum ('whole_blood', 'platelets', 'plasma', 'not_sure');

alter table public.blood_requests
  add column blood_component public.blood_component not null default 'not_sure';

drop function public.get_active_requests_for_me();
create function public.get_active_requests_for_me()
returns table (
  id uuid,
  blood_group public.blood_group,
  blood_component public.blood_component,
  units_needed smallint,
  city text,
  hospital_name text,
  urgency public.urgency_level,
  needed_by timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  my_response public.response_status,
  notes text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    r.blood_group,
    r.blood_component,
    r.units_needed,
    c.name,
    r.hospital_name,
    r.urgency,
    r.needed_by,
    least(r.expires_at, coalesce(r.needed_by, r.expires_at)),
    r.created_at,
    resp.status,
    r.notes
  from public.donors d
  join public.blood_requests r on r.requester_id <> d.profile_id
  join public.cities c on c.id = r.city_id
  left join public.request_responses resp on resp.request_id = r.id and resp.donor_id = d.profile_id
  where d.profile_id = (select auth.uid())
    and r.status = 'active'
    and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now())
    and (
      resp.status = 'accepted'
      or (
        c.is_active
        and c.name = 'Karachi'
        and r.city_id = d.city_id
        and r.blood_group = d.blood_group
        and d.available
        and (d.available_from is null or d.available_from <= current_date)
      )
    )
  order by case r.urgency when 'critical' then 0 when 'high' then 1 else 2 end, r.created_at desc, r.id;
$$;
revoke all on function public.get_active_requests_for_me() from public, anon;
grant execute on function public.get_active_requests_for_me() to authenticated;
