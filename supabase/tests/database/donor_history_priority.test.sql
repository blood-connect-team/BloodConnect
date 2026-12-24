-- #63: synthetic donors in the same area are ordered by history, then radius expands.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role)
select ('00000000-0000-4000-a063-' || lpad(n::text, 12, '0'))::uuid,
  'history-' || n || '@example.test', now(), 'authenticated', 'authenticated'
from generate_series(1, 6) n;
insert into public.profiles(id, full_name)
select id, 'Synthetic ' || right(id::text, 1) from auth.users
where id::text like '00000000-0000-4000-a063-%';
insert into public.donors(profile_id, blood_group, city_id, never_donated, last_donation_date)
values
 ('00000000-0000-4000-a063-000000000001', 'O+', current_setting('test.city')::smallint, true, null),
 ('00000000-0000-4000-a063-000000000002', 'O+', current_setting('test.city')::smallint, false, '2020-01-01'),
 ('00000000-0000-4000-a063-000000000003', 'O+', current_setting('test.city')::smallint, false, '2022-01-01'),
 ('00000000-0000-4000-a063-000000000004', 'O+', current_setting('test.city')::smallint, null, null),
 ('00000000-0000-4000-a063-000000000005', 'O+', current_setting('test.city')::smallint, true, null);
insert into blood_private.donor_area_pins(donor_id, city_id, latitude, longitude)
values
 ('00000000-0000-4000-a063-000000000001', current_setting('test.city')::smallint, 24.03, 67),
 ('00000000-0000-4000-a063-000000000002', current_setting('test.city')::smallint, 24.02, 67),
 ('00000000-0000-4000-a063-000000000003', current_setting('test.city')::smallint, 24.01, 67),
 ('00000000-0000-4000-a063-000000000004', current_setting('test.city')::smallint, 24.04, 67),
 ('00000000-0000-4000-a063-000000000005', current_setting('test.city')::smallint, 24.07, 67);
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency,
 contact_phone, units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
values ('00000000-0000-4000-b063-000000000001', '00000000-0000-4000-a063-000000000006',
 'O+', current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923000000000', 10, 24, 67, true);

-- Open each tier after its previous send window. The farther fresh donor waits.
do $$
declare expected integer;
begin
  for expected in 1..5 loop
    if expected > 1 then
      update blood_mail_private.alerts set status = 'accepted', accepted_at = now() - interval '61 seconds'
      where request_id = '00000000-0000-4000-b063-000000000001' and kind = 'new_request' and status = 'queued';
      perform blood_private.dispatch_email_batch('00000000-0000-4000-b063-000000000001');
    end if;
    perform set_config('test.priority_' || expected,
      (select count(*)::text from blood_mail_private.alerts
       where request_id = '00000000-0000-4000-b063-000000000001' and kind = 'new_request'
         and recipient_id = ('00000000-0000-4000-a063-' || lpad(expected::text, 12, '0'))::uuid), true);
    perform set_config('test.total_' || expected,
      (select count(*)::text from blood_mail_private.alerts
       where request_id = '00000000-0000-4000-b063-000000000001' and kind = 'new_request'), true);
  end loop;
end;
$$;
select is(current_setting('test.priority_1')::int, 1, 'never donated in first area');
select is(current_setting('test.priority_2')::int, 1, 'older donation before closer recent donor');
select is(current_setting('test.priority_3')::int, 1, 'recent donation follows older donation');
select is(current_setting('test.priority_4')::int, 1, 'unknown history follows known history');
select is(current_setting('test.priority_5')::int, 1, 'fresh donor in wider area follows first area');
select is(current_setting('test.total_1')::int, 1, 'only the first donor is contacted initially');
select is(current_setting('test.total_5')::int, 5, 'all five donors are contacted once after expansion');
select * from finish();
rollback;
