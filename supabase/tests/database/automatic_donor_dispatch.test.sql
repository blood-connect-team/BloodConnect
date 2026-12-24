begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(not has_function_privilege('authenticated', 'public.get_blood_worker_token()', 'EXECUTE'), 'users cannot read worker key');
select ok(not has_function_privilege('anon', 'public.get_blood_worker_token()', 'EXECUTE'), 'anonymous users cannot read worker key');
select ok(has_function_privilege('service_role', 'public.get_blood_worker_token()', 'EXECUTE'), 'worker can read key');
select ok(not has_function_privilege('authenticated', 'blood_private.dispatch_email_batch(uuid)', 'EXECUTE'), 'users cannot dispatch');
select ok((select relrowsecurity from pg_class where oid = 'blood_mail_private.worker_key'::regclass), 'key has RLS');
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a090-000000000001', 'one@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a090-000000000002', 'two@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a090-000000000003', 'owner@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name) select id, 'Synthetic' from auth.users
 where id in ('00000000-0000-4000-a090-000000000001','00000000-0000-4000-a090-000000000002','00000000-0000-4000-a090-000000000003');
insert into public.donors(profile_id, blood_group, city_id, never_donated, last_donation_date) values
 ('00000000-0000-4000-a090-000000000001', 'O+', current_setting('test.city')::smallint, true, null),
 ('00000000-0000-4000-a090-000000000002', 'O+', current_setting('test.city')::smallint, false, '2020-01-01');
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
 units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
 values ('00000000-0000-4000-b090-000000000001', '00000000-0000-4000-a090-000000000003', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923000000000', 1, 24, 67, true);
select blood_private.dispatch_email_batch('00000000-0000-4000-b090-000000000001');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b090-000000000001'
 and recipient_id = '00000000-0000-4000-a090-000000000001'), 1::bigint, 'never donated first');
select blood_private.dispatch_email_batch('00000000-0000-4000-b090-000000000001');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b090-000000000001'),
 1::bigint, 'pending delivery blocks next batch');
update blood_mail_private.alerts set status = 'accepted', accepted_at = now() - interval '61 seconds'
 where request_id = '00000000-0000-4000-b090-000000000001';
select blood_private.dispatch_email_batch('00000000-0000-4000-b090-000000000001');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b090-000000000001'
 and recipient_id = '00000000-0000-4000-a090-000000000002'), 1::bigint, 'dated donor follows after wait');

-- Three acceptances pause further contacts without marking the request fulfilled.
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a090-000000000004', 'three@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a090-000000000005', 'four@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name) values
 ('00000000-0000-4000-a090-000000000004', 'Synthetic'),
 ('00000000-0000-4000-a090-000000000005', 'Synthetic');
insert into public.donors(profile_id, blood_group, city_id, never_donated, last_donation_date) values
 ('00000000-0000-4000-a090-000000000004', 'O+', current_setting('test.city')::smallint, false, '2021-01-01'),
 ('00000000-0000-4000-a090-000000000005', 'O+', current_setting('test.city')::smallint, false, '2022-01-01');
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
 units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
 values ('00000000-0000-4000-b090-000000000002', '00000000-0000-4000-a090-000000000003', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923000000000', 3, 24, 67, true);
select set_config('test.alert_count', (select count(*)::text from blood_mail_private.alerts
 where request_id = '00000000-0000-4000-b090-000000000002' and kind = 'new_request'), true);
select is(current_setting('test.alert_count')::bigint, 1::bigint, 'first tier was contacted before target');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a090-000000000001","role":"authenticated"}', true);
insert into public.request_responses(request_id, donor_id, status)
 values ('00000000-0000-4000-b090-000000000002', '00000000-0000-4000-a090-000000000001', 'accepted');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a090-000000000002","role":"authenticated"}', true);
insert into public.request_responses(request_id, donor_id, status)
 values ('00000000-0000-4000-b090-000000000002', '00000000-0000-4000-a090-000000000002', 'accepted');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a090-000000000004","role":"authenticated"}', true);
insert into public.request_responses(request_id, donor_id, status)
 values ('00000000-0000-4000-b090-000000000002', '00000000-0000-4000-a090-000000000004', 'accepted');
update blood_mail_private.alerts set status = 'accepted', accepted_at = now() - interval '61 seconds'
 where request_id = '00000000-0000-4000-b090-000000000002' and kind = 'new_request';
select blood_private.dispatch_email_batch('00000000-0000-4000-b090-000000000002');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b090-000000000002' and kind = 'new_request'),
 current_setting('test.alert_count')::bigint, 'target prevents further alerts');
select is((select status::text from public.blood_requests where id = '00000000-0000-4000-b090-000000000002'),
 'active', 'acceptances do not fulfil the request');
select * from finish();
rollback;
