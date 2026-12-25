-- #25: requesters need verified email, never a donor profile; all fixtures roll back.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a025-000000000001', 'requester-25@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a025-000000000002', 'other-25@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a025-000000000003', 'unverified-25@example.test', null, 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a025-000000000004', 'admin-25@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a025-000000000005', 'donor-25@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, role) values
 ('00000000-0000-4000-a025-000000000001', 'Test Requester', 'user'),
 ('00000000-0000-4000-a025-000000000002', 'Test Other', 'user'),
 ('00000000-0000-4000-a025-000000000003', 'Test Unverified', 'user'),
 ('00000000-0000-4000-a025-000000000004', 'Test Admin', 'admin'),
 ('00000000-0000-4000-a025-000000000005', 'Test Donor', 'user');
insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a025-000000000005', 'O+', current_setting('test.city')::smallint);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a025-000000000001","role":"authenticated"}', true);
-- Model the trusted Edge Function insert after it verifies this user's email and challenge.
set local role service_role;
select ok(public.is_email_verified(), 'verified email is checked from Auth, not editable metadata');
select is((select count(*)::int from public.donors where profile_id = auth.uid()), 0, 'requester has no donor profile');
select lives_ok($$insert into public.blood_requests (id, requester_id, hospital_name, city_id, blood_group, urgency, units_needed, contact_phone, hospital_address, needed_by, patient_reference, notes, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
 values ('00000000-0000-4000-b025-000000000001', auth.uid(), ' Test Hospital ', current_setting('test.city')::smallint, 'O+', 'normal', 1, '+923000000000', 'Test campus, Karachi', now() + interval '6 hours', 'Private test label', repeat('a',500), 24, 67, true)$$, 'verified requester without donor profile creates a Normal request');
select is((select urgency::text from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), 'normal', 'Normal persists consistently');
select is((select hospital_name from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), 'Test Hospital', 'hospital is normalized server-side');
select is((select expires_at from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), now() + interval '6 hours', 'earlier deadline shortens initial expiry');
select is((select patient_reference from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), 'Private test label', 'owner can read private reference');
select is((select contact_phone::text from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), '+923000000000', 'owner can read own contact');
select is((select hospital_address from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), 'Test campus, Karachi', 'address persists');
select is((select notes from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), repeat('a', 500), '500-character donor notes persist');
select ok((select hospital_pin_confirmed and hospital_latitude = 24 and hospital_longitude = 67 from public.blood_requests where id = '00000000-0000-4000-b025-000000000001'), 'confirmed hospital pin persists');
select lives_ok($$insert into public.blood_requests (id, requester_id, hospital_name, city_id, blood_group, urgency, contact_phone)
 values ('00000000-0000-4000-b025-000000000002', auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'high', '+923000000000')$$, 'optional fields may all be omitted');
select is((select expires_at from public.blood_requests where id = '00000000-0000-4000-b025-000000000002'), now() + interval '48 hours', 'default lifetime is 48 hours');
select is((select units_needed::int from public.blood_requests where id = '00000000-0000-4000-b025-000000000002'), 1, 'units default to one');
select ok((select notes is null or notes = '' from public.blood_requests where id = '00000000-0000-4000-b025-000000000002'), 'donor notes may be omitted');
select is((select count(*)::int from public.blood_requests), 2, 'owner finds their own requests');

select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, contact_phone) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', '+923000000000')$$, '23514', null, 'omitted urgency is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', '', '+923000000000')$$, '22P02', null, 'blank urgency is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'medium', '+923000000000')$$, '22P02', null, 'old Medium value is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, needed_by) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', now())$$, '23514', null, 'deadline must be strictly future');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, notes) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', repeat('a',501))$$, '23514', null, '501-character notes are rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, hospital_address) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', repeat('a',251))$$, '23514', null, 'overlong address is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, patient_reference) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', repeat('a',61))$$, '23514', null, 'overlong private reference is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, units_needed) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', 0)$$, '23514', null, 'zero units are rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, units_needed) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', 11)$$, '23514', null, 'eleven units are rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values (auth.uid(), '  ', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000')$$, '23514', null, 'whitespace hospital name is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '03000000000')$$, '23514', null, 'phone must be normalized E.164');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, hospital_latitude, hospital_longitude, hospital_pin_confirmed) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', 91, 67, true)$$, '23514', null, 'out-of-range coordinates are rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, hospital_latitude, hospital_longitude) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', 24, 67)$$, '23514', null, 'unconfirmed pin is rejected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, hospital_latitude, hospital_pin_confirmed) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000', 24, true)$$, '23514', null, 'partial pin is rejected');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a025-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is_empty($$select * from public.blood_requests$$, 'unrelated account cannot read requester details');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values ('00000000-0000-4000-a025-000000000001', 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000')$$, '42501', null, 'forged owner is rejected');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a025-000000000003","role":"authenticated"}', true);
set local role authenticated;
select ok(not public.is_email_verified(), 'unverified email is detected');
select throws_ok($$insert into public.blood_requests (requester_id, hospital_name, city_id, blood_group, urgency, contact_phone) values (auth.uid(), 'Test Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000')$$, '42501', null, 'unverified account cannot create requests');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a025-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is_empty($$select * from public.blood_requests$$, 'admin cannot read another owner private reference or phone from raw table');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a025-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.get_active_requests_for_me() where id = '00000000-0000-4000-b025-000000000001'), 1, 'donor can still see a matching Normal request');
select is_empty($$select 1 from public.get_active_requests_for_me() r where to_jsonb(r) ?| array['patient_reference','contact_phone']$$, 'matching view has no private reference or requester phone fields');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b025-000000000001')$$, 'pre-acceptance donor has no contacts');
reset role;
set local role anon;
select throws_ok($$select * from public.blood_requests$$, '42501', null, 'signed-out visitor cannot read requests');
select throws_ok($$select public.is_email_verified()$$, '42501', null, 'anon cannot call verification helper');
reset role;
select * from finish();
rollback;
