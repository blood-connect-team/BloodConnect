begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a057-000000000001', 'cap-donor1@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a057-000000000002', 'cap-donor2@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a057-000000000004', 'cap-other@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a057-000000000003', 'cap-owner@example.test', now(), 'authenticated', 'authenticated');

insert into public.profiles (id, full_name) values
 ('00000000-0000-4000-a057-000000000001', 'Cap Donor 1'),
 ('00000000-0000-4000-a057-000000000002', 'Cap Donor 2'),
 ('00000000-0000-4000-a057-000000000004', 'Cap Other Owner'),
 ('00000000-0000-4000-a057-000000000003', 'Cap Owner');

insert into public.donors (profile_id, blood_group, city_id, never_donated, last_donation_date) values
 ('00000000-0000-4000-a057-000000000001', 'O+', current_setting('test.city')::smallint, true, null),
 ('00000000-0000-4000-a057-000000000002', 'O+', current_setting('test.city')::smallint, false, '2020-01-01');

insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
  units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
select ('00000000-0000-4000-b057-' || lpad(i::text, 12, '0'))::uuid,
  case when i <= 3 then '00000000-0000-4000-a057-000000000003'::uuid
    else '00000000-0000-4000-a057-000000000004'::uuid end, 'O+', current_setting('test.city')::smallint,
  'Synthetic Hospital', 'normal', '+923000000000', 1, 24, 67, true
from generate_series(1, 5) i;

-- 1. Rolling 24-hour cap boundary: 3 sends within 24h cap the 4th; older than 24h frees a slot.
set local role service_role;
select set_config('test.j1', public.queue_new_request_email('00000000-0000-4000-b057-000000000001', '00000000-0000-4000-a057-000000000001')::text, true);
select set_config('test.c1', public.claim_blood_email(current_setting('test.j1')::uuid)::text, true);
select ok(public.finish_blood_email(current_setting('test.j1')::uuid, (current_setting('test.c1')::jsonb->>'token')::uuid, 'accepted', 'provider_accepted', false), '1st accepted');

select set_config('test.j2', public.queue_new_request_email('00000000-0000-4000-b057-000000000002', '00000000-0000-4000-a057-000000000001')::text, true);
select set_config('test.c2', public.claim_blood_email(current_setting('test.j2')::uuid)::text, true);
select ok(public.finish_blood_email(current_setting('test.j2')::uuid, (current_setting('test.c2')::jsonb->>'token')::uuid, 'accepted', 'provider_accepted', false), '2nd accepted');

-- Retry on 3rd stays attached to the same alert and counts once toward the cap.
select set_config('test.j3', public.queue_new_request_email('00000000-0000-4000-b057-000000000003', '00000000-0000-4000-a057-000000000001')::text, true);
select set_config('test.c3a', public.claim_blood_email(current_setting('test.j3')::uuid)::text, true);
select ok(public.finish_blood_email(current_setting('test.j3')::uuid, (current_setting('test.c3a')::jsonb->>'token')::uuid, 'failed', 'provider_rejected', true), '3rd retryable failure');
select set_config('test.c3b', public.claim_blood_email(current_setting('test.j3')::uuid)::text, true);
select ok((current_setting('test.c3b')::jsonb->>'token') is not null, 'retry reclaims same alert without extra quota');
select ok(public.finish_blood_email(current_setting('test.j3')::uuid, (current_setting('test.c3b')::jsonb->>'token')::uuid, 'accepted', 'provider_accepted', false), '3rd retry accepted');
reset role;

update blood_mail_private.alerts set reserved_at = now() - interval '23 hours 59 minutes'
  where id = current_setting('test.j1')::uuid;

set local role service_role;
select set_config('test.j4', public.queue_new_request_email('00000000-0000-4000-b057-000000000004', '00000000-0000-4000-a057-000000000001')::text, true);
select is(public.claim_blood_email(current_setting('test.j4')::uuid), null::jsonb, '4th capped at 23h59m');
reset role;
select is((select reason from blood_mail_private.alerts where id = current_setting('test.j4')::uuid), 'quota', '4th skipped with quota');

-- 2. Dashboard matching remains visible even when donor is email-capped.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a057-000000000001","role":"authenticated"}', true);
select ok((select count(*) from public.get_active_requests_for_me()) >= 4, 'capped donor still sees matching requests on dashboard');

-- 3. Status event does not consume new-request cap and still claims when capped.
insert into public.request_responses (request_id, donor_id, status)
  values ('00000000-0000-4000-b057-000000000001', '00000000-0000-4000-a057-000000000001', 'accepted');
reset role;

update public.blood_requests set status = 'cancelled' where id = '00000000-0000-4000-b057-000000000001';
select set_config('test.status_alert', (
  select id::text from blood_mail_private.alerts
  where request_id = '00000000-0000-4000-b057-000000000001'
    and recipient_id = '00000000-0000-4000-a057-000000000001'
    and kind = 'cancelled'
), true);

set local role service_role;
select ok((public.claim_blood_email(current_setting('test.status_alert')::uuid)->>'token') is not null, 'status event bypasses new-request cap');
reset role;

-- Moving 1st alert past 24h frees a slot for 5th new_request.
update blood_mail_private.alerts set reserved_at = now() - interval '24 hours 1 minute'
  where id = current_setting('test.j1')::uuid;
set local role service_role;
select set_config('test.j5', public.queue_new_request_email('00000000-0000-4000-b057-000000000005', '00000000-0000-4000-a057-000000000001')::text, true);
select ok((public.claim_blood_email(current_setting('test.j5')::uuid)->>'token') is not null, '5th claimed after 24h boundary');
reset role;

-- Exactly 24 hours is outside the rolling window (not just 24h + 1m).
update blood_mail_private.alerts set reserved_at = now() - interval '24 hours'
  where id = current_setting('test.j2')::uuid;
select is((select count(*) from blood_mail_private.alerts
  where recipient_id = '00000000-0000-4000-a057-000000000001' and kind = 'new_request'
    and reserved_at > now() - interval '24 hours' and status in ('leased', 'accepted')),
  2::bigint, 'exactly 24-hour-old reservation frees its quota slot');

-- In-flight leases consume quota before the provider finishes. Critical does not bypass it.
update blood_mail_private.alerts set reserved_at = now()
  where id = current_setting('test.j2')::uuid;
update public.blood_requests set urgency = 'critical'
  where id = '00000000-0000-4000-b057-000000000004';
-- Reset only the previously skipped fixture to check the independent Critical path.
update blood_mail_private.alerts set status = 'queued', reason = null
  where id = current_setting('test.j4')::uuid;
select is(public.claim_blood_email(current_setting('test.j4')::uuid), null::jsonb,
  'critical request cannot bypass quota including an in-flight lease');
select is((select reason from blood_mail_private.alerts where id = current_setting('test.j4')::uuid),
  'quota', 'critical quota skip has accurate reason');
select is(public.queue_new_request_email('00000000-0000-4000-b057-000000000005',
  '00000000-0000-4000-a057-000000000001'), current_setting('test.j5')::uuid,
  'queue retry retains the original notification identity');
select is((select count(*) from public.notifications where channel = 'in_app' and kind = 'new_request'
  and request_id = '00000000-0000-4000-b057-000000000004'
  and recipient_id = '00000000-0000-4000-a057-000000000001'), 1::bigint,
  'email quota skip leaves exactly one inbox entry');

select * from finish();
rollback;
