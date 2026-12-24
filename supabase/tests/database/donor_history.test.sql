begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(not has_function_privilege('anon', 'public.get_my_donor_history()', 'EXECUTE'), 'anonymous access denied');
select ok(has_function_privilege('authenticated', 'public.get_my_donor_history()', 'EXECUTE'), 'signed-in access granted');
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a037-000000000001', 'first@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a037-000000000002', 'second@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a037-000000000003', 'owner@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name, phone) values
 ('00000000-0000-4000-a037-000000000001', 'Synthetic First', '+923001370001'),
 ('00000000-0000-4000-a037-000000000002', 'Synthetic Second', '+923001370002'),
 ('00000000-0000-4000-a037-000000000003', 'Synthetic Owner', '+923001370003');
insert into public.donors(profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a037-000000000001', 'O+', current_setting('test.city')::smallint),
 ('00000000-0000-4000-a037-000000000002', 'O+', current_setting('test.city')::smallint);
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone, notes, patient_reference)
 values ('00000000-0000-4000-b037-000000000001', '00000000-0000-4000-a037-000000000003', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923001370003', 'Private notes', 'Private reference');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000001","role":"authenticated"}', true);
insert into public.request_responses(request_id, donor_id) values ('00000000-0000-4000-b037-000000000001', auth.uid());
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000002","role":"authenticated"}', true);
insert into public.request_responses(request_id, donor_id) values ('00000000-0000-4000-b037-000000000001', auth.uid());
set local role authenticated;
select is((select count(*) from public.get_my_donor_history()), 1::bigint, 'second donor sees only own response');
select is((select response_id from public.get_my_donor_history()),
 (select id from public.request_responses where donor_id = auth.uid()), 'history belongs to caller');
select is((select hospital_name from public.get_my_donor_history()), 'Synthetic Hospital', 'summary includes hospital');
select is((select request_status from public.get_my_donor_history()), 'active', 'active status shown');
select lives_ok($$update public.request_responses set status='withdrawn' where donor_id=auth.uid()$$, 'withdrawal succeeds');
select is((select response_status::text from public.get_my_donor_history()), 'withdrawn', 'withdrawal shown');
reset role;
update public.blood_requests set status='fulfilled' where id='00000000-0000-4000-b037-000000000001';
set local role authenticated;
select is((select request_status from public.get_my_donor_history()), 'fulfilled', 'final status shown without contacts');
select is((select count(*) from public.get_my_donor_history()), 1::bigint, 'history remains bounded to caller');
reset role;
delete from public.blood_requests where id='00000000-0000-4000-b037-000000000001';
set local role authenticated;
select is_empty($$select * from public.get_my_donor_history()$$, 'deleted requests are not reconstructed');
reset role;
set local role anon;
select throws_ok($$select * from public.get_my_donor_history()$$, '42501', null, 'anonymous execution denied');
reset role;
select * from finish();
rollback;
