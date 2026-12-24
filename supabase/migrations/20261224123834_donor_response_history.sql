-- Return only the signed-in donor's non-contact history. Deleted rows are never reconstructed.
create function public.get_my_donor_history()
returns table (
  response_id uuid, responded_at timestamptz, hospital_name text, city text,
  blood_group public.blood_group, response_status public.response_status, request_status text
)
language sql stable security definer set search_path = '' as $$
  select x.id, x.created_at, r.hospital_name, c.name, r.blood_group, x.status,
    case when r.id is null then 'removed'
      when r.status = 'active' and (r.expires_at <= now() or r.needed_by <= now()) then 'expired'
      else r.status::text end
  from public.request_responses x
  left join public.blood_requests r on r.id = x.request_id
  left join public.cities c on c.id = r.city_id
  where x.donor_id = (select auth.uid())
  order by x.created_at desc, x.id;
$$;
revoke all on function public.get_my_donor_history() from public, anon;
grant execute on function public.get_my_donor_history() to authenticated;
