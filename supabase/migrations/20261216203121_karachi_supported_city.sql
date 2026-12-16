-- #22: restrict new donor/request city selections without deleting historical references.
update public.cities set is_active = (lower(name) = 'karachi');

-- Keep names available for the caller's own historical records, never as new form options.
create policy "Cities: read own historical references"
  on public.cities for select to authenticated
  using (
    exists (select 1 from public.donors d
      where d.profile_id = (select auth.uid()) and d.city_id = cities.id)
    or exists (select 1 from public.blood_requests r
      where r.requester_id = (select auth.uid()) and r.city_id = cities.id)
  );

create function public.enforce_supported_city()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.cities c where c.id = new.city_id and c.is_active) then
    raise exception using errcode = '23514', message = 'Choose an active supported city.';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_supported_city() from public, anon, authenticated;

-- Checking only city assignments leaves historical status/availability updates possible.
create trigger donors_supported_city before insert or update of city_id on public.donors
  for each row execute function public.enforce_supported_city();
create trigger requests_supported_city before insert or update of city_id on public.blood_requests
  for each row execute function public.enforce_supported_city();
