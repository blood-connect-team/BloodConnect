begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('00000000-0000-4000-a088-' || lpad(n::text,12,'0'))::uuid,
  'directions-' || n || '@example.test', now(), 'authenticated', 'authenticated'
from generate_series(1,3) n;
insert into public.profiles (id, full_name, phone)
select id, 'Synthetic Directions ' || right(id::text,1),
  ('+92300088000' || right(id::text,1))::public.phone_e164
from auth.users where id::text like '00000000-0000-4000-a088-%';
insert into public.donors (profile_id, blood_group, city_id)
select id, 'O+'::public.blood_group, current_setting('test.city')::smallint
from auth.users where id::text like '00000000-0000-4000-a088-%' and right(id::text,1) <> '1';
insert into public.blood_requests
  (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
   hospital_address, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
values ('00000000-0000-4000-b088-000000000001', '00000000-0000-4000-a088-000000000001',
  'O+', current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal',
  '+923000880001', 'Synthetic Main Road', 24.9, 67.1, true);

select ok(not has_function_privilege('anon', 'public.get_active_requests_for_me()', 'EXECUTE'), 'anonymous execution denied');
select ok(has_function_privilege('authenticated', 'public.get_active_requests_for_me()', 'EXECUTE'), 'authenticated execution allowed');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000002","role":"authenticated"}',true);
set local role authenticated;
select is((select count(*)::int from public.get_active_requests_for_me()), 1, 'matching donor sees request');
select ok((select hospital_address is null and hospital_latitude is null and hospital_longitude is null
  and not hospital_pin_confirmed from public.get_active_requests_for_me()), 'no destination details before acceptance');
insert into public.request_responses (request_id, donor_id)
values ('00000000-0000-4000-b088-000000000001', auth.uid());
select ok((select hospital_address = 'Synthetic Main Road' and hospital_latitude = 24.9
  and hospital_longitude = 67.1 and hospital_pin_confirmed from public.get_active_requests_for_me()),
  'accepted donor receives confirmed hospital destination');
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000003","role":"authenticated"}',true);
set local role authenticated;
select ok((select hospital_address is null and hospital_latitude is null and hospital_longitude is null
  and not hospital_pin_confirmed from public.get_active_requests_for_me()), 'another matching donor cannot see destination details');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000002","role":"authenticated"}',true);
set local role authenticated;
update public.request_responses set status = 'withdrawn' where donor_id = auth.uid();
select ok((select hospital_address is null and hospital_latitude is null and hospital_longitude is null
  and not hospital_pin_confirmed from public.get_active_requests_for_me()), 'withdrawal removes destination details');
reset role;
update public.blood_requests set status = 'cancelled' where id = '00000000-0000-4000-b088-000000000001';
set local role authenticated;
select is_empty($$select * from public.get_active_requests_for_me()$$, 'cancelled request is no longer returned');
reset role;
select * from finish();
rollback;
