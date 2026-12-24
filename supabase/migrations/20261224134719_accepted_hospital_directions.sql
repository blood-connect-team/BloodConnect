create function public.get_accepted_hospital_destination(p_request_id uuid)
returns table (hospital_name text, hospital_latitude double precision, hospital_longitude double precision)
language sql stable security definer set search_path = '' as $$
  select r.hospital_name, r.hospital_latitude, r.hospital_longitude
  from public.blood_requests r join public.request_responses x on x.request_id = r.id
  where r.id = p_request_id and x.donor_id = (select auth.uid()) and x.status = 'accepted'
    and r.status = 'active' and r.expires_at > now() and (r.needed_by is null or r.needed_by > now())
    and r.hospital_pin_confirmed;
$$;
revoke all on function public.get_accepted_hospital_destination(uuid) from public, anon;
grant execute on function public.get_accepted_hospital_destination(uuid) to authenticated;
