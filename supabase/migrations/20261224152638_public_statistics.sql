create function public.public_stats()
returns table (donor_count bigint, fulfilled_count bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.donors),
    (select count(*) from public.blood_requests where status = 'fulfilled');
$$;
revoke all on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated;
