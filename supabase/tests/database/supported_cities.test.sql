-- #22: synthetic fixtures, all changes rolled back; no hosted or real donor data.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select set_config('test.karachi', (select id::text from public.cities where name = 'Karachi'), true);
select set_config('test.lahore', (select id::text from public.cities where name = 'Lahore'), true);
insert into auth.users (id, email, aud, role) values
 ('00000000-0000-4000-c022-000000000001', 'city-history@example.test', 'authenticated', 'authenticated'),
 ('00000000-0000-4000-c022-000000000002', 'city-new@example.test', 'authenticated', 'authenticated');
update auth.users set email_confirmed_at = now() where id::text like '00000000-0000-4000-c022-%';
insert into public.profiles (id, full_name) values
 ('00000000-0000-4000-c022-000000000001', 'Test Historical Owner'),
 ('00000000-0000-4000-c022-000000000002', 'Test New Owner');

-- Model records created while another city was supported, then deactivated.
update public.cities set is_active = true where name = 'Lahore';
insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-c022-000000000001', 'O+', current_setting('test.lahore')::smallint);
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, contact_phone, urgency) values
 ('00000000-0000-4000-c022-000000000003', '00000000-0000-4000-c022-000000000001', 'O+', current_setting('test.lahore')::smallint, 'Test Hospital', '+923000000000', 'high');
update public.cities set is_active = false where name = 'Lahore';

set local role anon;
select is((select array_agg(name::text) from public.cities), array['Karachi'], 'public city list is Karachi only');
select throws_ok($$update public.cities set is_active = true$$, '42501', null, 'anon cannot enable cities');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-c022-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select city_id from public.donors where profile_id = auth.uid()), current_setting('test.lahore')::smallint, 'historical donor keeps original city ID');
select is((select c.name from public.donors d join public.cities c on c.id = d.city_id where d.profile_id = auth.uid()), 'Lahore', 'owner can still read historical donor city name');
select is((select c.name from public.blood_requests r join public.cities c on c.id = r.city_id where r.id = '00000000-0000-4000-c022-000000000003'), 'Lahore', 'owner can still read historical request city name');
select is((select array_agg(name::text) from public.cities where is_active), array['Karachi'], 'active form options exclude the owner historical city');
select lives_ok($$update public.donors set available = false where profile_id = auth.uid()$$, 'legacy donor may turn availability off');
select lives_ok($$update public.blood_requests set status = 'cancelled' where id = '00000000-0000-4000-c022-000000000003'$$, 'legacy request may be cancelled');
select throws_ok($$update public.donors set city_id = current_setting('test.lahore')::smallint where profile_id = auth.uid()$$, '23514', 'Choose an active supported city.', 'explicit reassignment of inactive city fails, even unchanged');
select lives_ok($$update public.donors set city_id = current_setting('test.karachi')::smallint where profile_id = auth.uid()$$, 'legacy donor may deliberately choose supported Karachi');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-c022-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is_empty($$select * from public.cities where name = 'Lahore'$$, 'unrelated account cannot read inactive historical city');
select throws_ok($$insert into public.donors (profile_id, blood_group, city_id) values (auth.uid(), 'O+', current_setting('test.lahore')::smallint)$$, '23514', 'Choose an active supported city.', 'direct donor insert rejects inactive city');
select throws_ok($$insert into public.donors (profile_id, blood_group, city_id) values (auth.uid(), 'O+', 32000)$$, '23514', 'Choose an active supported city.', 'direct donor insert rejects unknown city ID');
select throws_ok($$insert into public.donors (profile_id, blood_group, city_id) values (auth.uid(), 'O+', 'Other')$$, '22P02', null, 'free-text Other cannot bypass the city ID');
select lives_ok($$insert into public.donors (profile_id, blood_group, city_id) values (auth.uid(), 'O+', current_setting('test.karachi')::smallint)$$, 'direct donor insert accepts Karachi');
select throws_ok($$update public.donors set city_id = current_setting('test.lahore')::smallint where profile_id = auth.uid()$$, '23514', 'Choose an active supported city.', 'direct donor update rejects inactive city');
select throws_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency) values (auth.uid(), 'O+', current_setting('test.lahore')::smallint, 'Test Hospital', '+923000000000', 'high')$$, '42501', null, 'direct request insert is denied without challenge verification');
select throws_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency) values (auth.uid(), 'O+', 32000, 'Test Hospital', '+923000000000', 'high')$$, '42501', null, 'unknown city direct insert is denied before challenge verification');
select throws_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency) values (auth.uid(), 'O+', current_setting('test.karachi')::smallint, 'Test Hospital', '+923000000000', 'high')$$, '42501', null, 'request creation must pass through challenge verification');
select throws_ok($$update public.cities set is_active = true$$, '42501', null, 'authenticated user cannot enable cities');
reset role;

update public.cities set is_active = false where name = 'Karachi';
set local role authenticated;
select throws_ok($$update public.donors set city_id = current_setting('test.karachi')::smallint where profile_id = auth.uid()$$, '23514', 'Choose an active supported city.', 'new city assignments fail if support is later disabled');
select throws_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency) values (auth.uid(), 'O+', current_setting('test.karachi')::smallint, 'Test Hospital', '+923000000000', 'high')$$, '23514', 'Choose an active supported city.', 'request creation checks current support at write time');
reset role;

select * from finish();
rollback;
