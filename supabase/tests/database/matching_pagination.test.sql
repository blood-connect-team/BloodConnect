-- #23: all synthetic candidates must be reachable through the worker cursor.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role)
select ('00000000-0000-4000-a023-' || lpad(n::text, 12, '0'))::uuid,
  'matching-' || n || '@example.test', now(), 'authenticated', 'authenticated'
from generate_series(1, 61) n;
insert into public.profiles(id, full_name)
select id, 'Synthetic matching profile' from auth.users where id::text like '00000000-0000-4000-a023-%';
insert into public.donors(profile_id, blood_group, city_id)
select id, 'AB-', current_setting('test.city')::smallint from public.profiles
where id::text like '00000000-0000-4000-a023-%'
  and id <> '00000000-0000-4000-a023-000000000061';
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone)
values ('00000000-0000-4000-b023-000000000001', '00000000-0000-4000-a023-000000000061',
 'AB-', current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923000000000');

create temporary table seen_candidates(id uuid);
do $$
declare
  cursor_id uuid;
  candidate record;
  page_count integer;
  page_number integer := 0;
begin
  loop
    page_count := 0;
    for candidate in select donor_id from public.dispatch_candidate_page(
      '00000000-0000-4000-b023-000000000001', cursor_id, 25
    ) loop
      insert into seen_candidates values (candidate.donor_id);
      cursor_id := candidate.donor_id;
      page_count := page_count + 1;
    end loop;
    page_number := page_number + 1;
    exit when page_count < 25 or page_number >= 100;
  end loop;
end;
$$;
select is((select count(distinct id)::int from seen_candidates where id::text like '00000000-0000-4000-a023-%'),
  60, 'all 60 synthetic donors appear across pages');
select is((select count(*)::int from seen_candidates), (select count(distinct id)::int from seen_candidates),
  'cursor pages do not repeat candidates');
select * from finish();
rollback;
