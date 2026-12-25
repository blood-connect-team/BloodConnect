begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a035-000000000001', 'pref-donor1@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a035-000000000002', 'pref-donor2@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a035-000000000003', 'pref-requester@example.test', now(), 'authenticated', 'authenticated');

insert into public.profiles (id, full_name) values
 ('00000000-0000-4000-a035-000000000001', 'Synthetic Donor One'),
 ('00000000-0000-4000-a035-000000000002', 'Synthetic Donor Two'),
 ('00000000-0000-4000-a035-000000000003', 'Synthetic Requester');

insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a035-000000000001', 'O+', current_setting('test.city')::smallint),
 ('00000000-0000-4000-a035-000000000002', 'O+', current_setting('test.city')::smallint);

select is((select quiet_hours_enabled from public.donors where profile_id = '00000000-0000-4000-a035-000000000001'), false, 'quiet hours default off');
select is((select quiet_hours_start from public.donors where profile_id = '00000000-0000-4000-a035-000000000001'), '22:00:00'::time, 'quiet hours start defaults to 22:00');
select is((select quiet_hours_end from public.donors where profile_id = '00000000-0000-4000-a035-000000000001'), '07:00:00'::time, 'quiet hours end defaults to 07:00');

select throws_ok(
  $$update public.donors set quiet_hours_start = '22:00:00', quiet_hours_end = '22:00:00' where profile_id = '00000000-0000-4000-a035-000000000001'$$,
  '23514', null, 'equal quiet hours start and end rejected'
);

-- Quiet-hours helper covers default-off, overnight Asia/Karachi, and same-day ranges.
select is(blood_mail_private.is_in_quiet_hours(false, '22:00', '07:00', '2026-12-25 23:00:00+05'::timestamptz), false, 'disabled quiet hours never match');
select is(blood_mail_private.is_in_quiet_hours(true, '22:00', '07:00', '2026-12-25 22:00:00+05'::timestamptz), true, 'overnight start inclusive');
select is(blood_mail_private.is_in_quiet_hours(true, '22:00', '07:00', '2026-12-26 06:59:00+05'::timestamptz), true, 'overnight before end');
select is(blood_mail_private.is_in_quiet_hours(true, '22:00', '07:00', '2026-12-26 07:00:00+05'::timestamptz), false, 'overnight end exclusive');
select is(blood_mail_private.is_in_quiet_hours(true, '09:00', '17:00', '2026-12-25 12:30:00+05'::timestamptz), true, 'same-day inside range');
select is(blood_mail_private.is_in_quiet_hours(true, '09:00', '17:00', '2026-12-25 18:00:00+05'::timestamptz), false, 'same-day outside range');

-- Unsubscribe tokens table is locked down.
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'blood_mail_private' and c.relname = 'unsubscribe_tokens'), 'unsubscribe_tokens has RLS');
set local role anon;
select throws_ok($$select * from blood_mail_private.unsubscribe_tokens$$, '42501', null, 'anon cannot read unsubscribe_tokens');
reset role;

-- Claiming an alert issues an unsubscribeToken; requester-only status email is skipped with preference.
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone) values
 ('00000000-0000-4000-b035-000000000001', '00000000-0000-4000-a035-000000000003', 'O+',
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'high', '+923000000000');

set local role service_role;
select set_config('test.job1', public.queue_new_request_email('00000000-0000-4000-b035-000000000001',
 '00000000-0000-4000-a035-000000000001')::text, true);
select set_config('test.claim1', public.claim_blood_email(current_setting('test.job1')::uuid)::text, true);
select ok((current_setting('test.claim1')::jsonb->>'unsubscribeToken') is not null, 'claim includes unsubscribeToken');
reset role;

-- Tampered/unknown token fails without login; real token only disables its recipient's notify_email.
set local role anon;
select is(public.unsubscribe_from_email_alerts(gen_random_uuid()), false, 'unknown token rejected');
select is(public.unsubscribe_from_email_alerts((current_setting('test.claim1')::jsonb->>'unsubscribeToken')::uuid),
  true, 'valid token unsubscribes without login');
reset role;

select is((select notify_email from public.donors where profile_id = '00000000-0000-4000-a035-000000000001'),
  false, 'recipient notify_email disabled');
select is((select available from public.donors where profile_id = '00000000-0000-4000-a035-000000000001'),
  true, 'recipient availability untouched');
select is((select notify_email from public.donors where profile_id = '00000000-0000-4000-a035-000000000002'),
  true, 'other donor notify_email untouched');

-- Requester-only account status event is skipped with preference.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a035-000000000002","role":"authenticated"}', true);
insert into public.request_responses (request_id, donor_id) values
 ('00000000-0000-4000-b035-000000000001', auth.uid());
reset role;

select set_config('test.owner_alert', (
  select id::text from blood_mail_private.alerts
  where kind = 'accepted' and recipient_id = '00000000-0000-4000-a035-000000000003'
), true);

set local role service_role;
select is(public.claim_blood_email(current_setting('test.owner_alert')::uuid), null::jsonb, 'requester-only email skipped');
reset role;
select is((select reason from blood_mail_private.alerts where id = current_setting('test.owner_alert')::uuid),
  'preference', 'requester-only skip reason is preference');

-- Use the current Karachi time so these checks do not depend on the CI clock.
update public.donors set quiet_hours_enabled = true,
  quiet_hours_start = (now() at time zone 'Asia/Karachi' - interval '1 hour')::time,
  quiet_hours_end = (now() at time zone 'Asia/Karachi' + interval '1 hour')::time
where profile_id = '00000000-0000-4000-a035-000000000002';
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone) values
 ('00000000-0000-4000-b035-000000000002', '00000000-0000-4000-a035-000000000003', 'O+', current_setting('test.city')::smallint, 'Synthetic Hospital', 'high', '+923000000000'),
 ('00000000-0000-4000-b035-000000000003', '00000000-0000-4000-a035-000000000003', 'O+', current_setting('test.city')::smallint, 'Synthetic Hospital', 'critical', '+923000000000');
select set_config('test.quiet_job', public.queue_new_request_email('00000000-0000-4000-b035-000000000002', '00000000-0000-4000-a035-000000000002')::text, true);
select is(public.claim_blood_email(current_setting('test.quiet_job')::uuid), null::jsonb, 'high respects quiet hours');
select is((select reason from blood_mail_private.alerts where id = current_setting('test.quiet_job')::uuid), 'quiet_hours', 'quiet hours skip is recorded');
select set_config('test.critical_job', public.queue_new_request_email('00000000-0000-4000-b035-000000000003', '00000000-0000-4000-a035-000000000002')::text, true);
select ok(public.claim_blood_email(current_setting('test.critical_job')::uuid) is not null, 'critical bypasses quiet hours');
select * from finish();
rollback;
