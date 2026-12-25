begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a031-000000000001', 'mail-donor@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a031-000000000002', 'mail-owner@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a031-000000000003', 'mail-owner-two@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, full_name) values
 ('00000000-0000-4000-a031-000000000001', 'Synthetic donor'),
 ('00000000-0000-4000-a031-000000000002', 'Synthetic requester'),
 ('00000000-0000-4000-a031-000000000003', 'Synthetic second requester');
insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a031-000000000001', 'O+', current_setting('test.city')::smallint);
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone)
select ('00000000-0000-4000-b031-' || lpad(i::text, 12, '0'))::uuid,
 case when i = 4 then '00000000-0000-4000-a031-000000000003'::uuid else '00000000-0000-4000-a031-000000000002'::uuid end, 'O+', current_setting('test.city')::smallint,
 'Synthetic Hospital', 'normal', '+923000000000' from generate_series(1, 4) i;

select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'blood_mail_private' and c.relname = 'alerts'), 'queue has RLS');
select ok(not has_schema_privilege('authenticated', 'blood_mail_private', 'USAGE'), 'users cannot access private queue');
select ok(not has_function_privilege('authenticated', 'public.claim_blood_email(uuid)', 'EXECUTE'), 'users cannot claim emails');
select ok(not has_function_privilege('anon', 'public.queue_new_request_email(uuid,uuid)', 'EXECUTE'), 'anonymous cannot enqueue');
select ok(not has_function_privilege('authenticated', 'public.list_blood_email_work(integer)', 'EXECUTE'), 'users cannot list work');
select ok(has_function_privilege('service_role', 'public.claim_blood_email(uuid)', 'EXECUTE'), 'server can claim');
set local role authenticated;
select throws_ok($$select * from blood_mail_private.alerts$$, '42501', null, 'direct queue reads denied');
reset role;

set local role service_role;
select set_config('test.job1', public.queue_new_request_email('00000000-0000-4000-b031-000000000001',
 '00000000-0000-4000-a031-000000000001')::text, true);
select is(public.queue_new_request_email('00000000-0000-4000-b031-000000000001',
 '00000000-0000-4000-a031-000000000001')::text, current_setting('test.job1'), 'enqueue is idempotent');
select set_config('test.claim1', public.claim_blood_email(current_setting('test.job1')::uuid)::text, true);
select is((current_setting('test.claim1')::jsonb->>'address'), 'mail-donor@example.test', 'server receives authorized address');
select is(public.claim_blood_email(current_setting('test.job1')::uuid), null::jsonb, 'duplicate claim denied');
select is(public.finish_blood_email(current_setting('test.job1')::uuid, gen_random_uuid(), 'accepted', 'provider_accepted', false),
 false, 'wrong lease cannot finish');
select ok(public.finish_blood_email(current_setting('test.job1')::uuid, (current_setting('test.claim1')::jsonb->>'token')::uuid,
 'accepted', 'provider_accepted', false), 'provider acceptance recorded');
select set_config('test.job2', public.queue_new_request_email('00000000-0000-4000-b031-000000000002',
 '00000000-0000-4000-a031-000000000001')::text, true);
select set_config('test.claim2', public.claim_blood_email(current_setting('test.job2')::uuid)::text, true);
select ok(public.finish_blood_email(current_setting('test.job2')::uuid, (current_setting('test.claim2')::jsonb->>'token')::uuid,
 'accepted', 'provider_accepted', false), 'second accepted');
select set_config('test.job3', public.queue_new_request_email('00000000-0000-4000-b031-000000000003',
 '00000000-0000-4000-a031-000000000001')::text, true);
select set_config('test.claim3', public.claim_blood_email(current_setting('test.job3')::uuid)::text, true);
select ok(public.finish_blood_email(current_setting('test.job3')::uuid, (current_setting('test.claim3')::jsonb->>'token')::uuid,
 'accepted', 'provider_accepted', false), 'third accepted');
select set_config('test.job4', public.queue_new_request_email('00000000-0000-4000-b031-000000000004',
 '00000000-0000-4000-a031-000000000001')::text, true);
select is(public.claim_blood_email(current_setting('test.job4')::uuid), null::jsonb, 'fourth new email capped');
reset role;
select is((select reason from blood_mail_private.alerts where id = current_setting('test.job4')::uuid), 'quota', 'quota skip recorded');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a031-000000000001","role":"authenticated"}', true);
set local role authenticated;
insert into public.request_responses (request_id, donor_id) values
 ('00000000-0000-4000-b031-000000000001', auth.uid());
reset role;
select is((select count(*) from blood_mail_private.alerts where kind = 'accepted'
 and recipient_id = '00000000-0000-4000-a031-000000000002'), 1::bigint, 'response queues owner update');
select is((select count(*) from public.notifications where kind = 'accepted' and channel = 'in_app'
 and recipient_id = '00000000-0000-4000-a031-000000000002'), 1::bigint, 'acceptance reaches owner inbox');
select is((select count(*) from public.notifications where kind = 'accepted' and channel = 'in_app'
 and recipient_id = '00000000-0000-4000-a031-000000000001'), 0::bigint, 'donor is not notified about own acceptance');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a031-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from public.notifications where kind = 'accepted' and channel = 'in_app'),
  1::bigint, 'owner can read their private acceptance event');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a031-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from public.notifications where kind = 'accepted' and channel = 'in_app'),
  0::bigint, 'donor cannot read owner inbox');
update public.request_responses set status = 'withdrawn' where request_id = '00000000-0000-4000-b031-000000000001' and donor_id = auth.uid();
update public.request_responses set status = 'withdrawn' where request_id = '00000000-0000-4000-b031-000000000001' and donor_id = auth.uid();
reset role;
select is((select count(*) from public.notifications where kind = 'withdrawn' and channel = 'in_app'
 and recipient_id = '00000000-0000-4000-a031-000000000002'), 1::bigint, 'withdrawal retry creates one owner event');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a031-000000000001","role":"authenticated"}', true);
set local role authenticated;
update public.request_responses set status = 'accepted' where request_id = '00000000-0000-4000-b031-000000000001' and donor_id = auth.uid();
reset role;
select is((select count(*) from public.notifications where kind = 'accepted' and channel = 'in_app'
 and recipient_id = '00000000-0000-4000-a031-000000000002'), 2::bigint, 'fresh re-acceptance creates one new event');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a031-000000000002","role":"authenticated"}', true);
set local role authenticated;
update public.blood_requests set status = 'cancelled' where id = '00000000-0000-4000-b031-000000000001';
reset role;
select is((select count(*) from public.notifications where kind = 'cancelled' and channel = 'in_app'
 and recipient_id = '00000000-0000-4000-a031-000000000001'), 1::bigint, 'accepted donor receives cancellation');
select * from finish();
rollback;
rollback;
