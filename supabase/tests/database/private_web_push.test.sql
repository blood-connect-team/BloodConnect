begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok((select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'blood_push_private' and c.relkind = 'r'), 'push tables have RLS');
select ok(not has_function_privilege('authenticated', 'public.claim_blood_push(uuid)', 'EXECUTE'), 'users cannot claim push jobs');
select ok(not has_function_privilege('anon', 'public.list_blood_push_work()', 'EXECUTE'), 'anonymous users cannot list jobs');
select ok(has_function_privilege('service_role', 'public.claim_blood_push(uuid)', 'EXECUTE'), 'sender can claim jobs');
select ok(not has_schema_privilege('authenticated', 'blood_push_private', 'USAGE'), 'subscriptions are private');
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a138-000000000001', 'push-one@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a138-000000000002', 'push-two@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name) select id, 'Synthetic' from auth.users
 where id in ('00000000-0000-4000-a138-000000000001','00000000-0000-4000-a138-000000000002');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a138-000000000001","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.save_my_push_subscription('https://127.0.0.1/private', repeat('A',87), repeat('A',22))$$,
 '22023', null, 'private network endpoint rejected');
select lives_ok($$select public.save_my_push_subscription('https://fcm.googleapis.com/fcm/send/test', repeat('A',87), repeat('A',22))$$,
 'owner can save subscription');
select ok(public.has_my_push_subscription('https://fcm.googleapis.com/fcm/send/test'), 'owner sees subscription');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a138-000000000002","role":"authenticated"}', true);
set local role authenticated;
select ok(not public.has_my_push_subscription('https://fcm.googleapis.com/fcm/send/test'), 'other user cannot see subscription');
select throws_ok($$select public.save_my_push_subscription('https://fcm.googleapis.com/fcm/send/test', repeat('B',87), repeat('B',22))$$,
 '42501', null, 'other user cannot take over subscription');
select lives_ok($$select public.remove_my_push_subscription('https://fcm.googleapis.com/fcm/send/test')$$, 'other user cannot remove owner data');
reset role;
select is((select count(*) from blood_push_private.subscriptions), 1::bigint, 'owner subscription remains');
insert into public.donors(profile_id, blood_group, city_id, notify_email)
 select '00000000-0000-4000-a138-000000000001', 'O+', id, false from public.cities where name = 'Karachi';
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
 units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
 select '00000000-0000-4000-b138-000000000001', '00000000-0000-4000-a138-000000000002', 'O+', id,
 'Synthetic Hospital', 'normal', '+923000000000', 1, 24, 67, true from public.cities where name = 'Karachi';
select is((select count(*) from blood_push_private.jobs j join blood_mail_private.alerts a on a.id = j.alert_id
 where a.request_id = '00000000-0000-4000-b138-000000000001'), 1::bigint, 'push-only donor receives a queued job');
select ok(public.claim_blood_push((select j.id from blood_push_private.jobs j join blood_mail_private.alerts a on a.id = j.alert_id
 where a.request_id = '00000000-0000-4000-b138-000000000001')) is not null, 'eligible push can be claimed');
select * from finish();
rollback;
