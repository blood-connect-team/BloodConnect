begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a126-000000000001', 'first@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a126-000000000002', 'second@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a126-000000000003', 'owner@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name, phone) values
 ('00000000-0000-4000-a126-000000000001', 'Synthetic First', '+923001260001'),
 ('00000000-0000-4000-a126-000000000002', 'Synthetic Second', '+923001260002'),
 ('00000000-0000-4000-a126-000000000003', 'Synthetic Owner', '+923001260003');
insert into public.donors(profile_id, blood_group, city_id, never_donated, last_donation_date) values
 ('00000000-0000-4000-a126-000000000001', 'O+', current_setting('test.city')::smallint, true, null),
 ('00000000-0000-4000-a126-000000000002', 'O+', current_setting('test.city')::smallint, false, '2020-01-01');
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency,
 contact_phone, units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
 values ('00000000-0000-4000-b126-000000000001', '00000000-0000-4000-a126-000000000003', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923001260003', 1, 24, 67, true);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a126-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$insert into public.request_responses(request_id, donor_id) values ('00000000-0000-4000-b126-000000000001', auth.uid())$$, 'donor accepts');
select is((select count(*) from public.get_request_contacts('00000000-0000-4000-b126-000000000001')), 1::bigint, 'accepted donor sees requester');
reset role;
update blood_mail_private.alerts set status = 'accepted', accepted_at = now() - interval '61 seconds'
 where request_id = '00000000-0000-4000-b126-000000000001' and kind = 'new_request';
select blood_private.dispatch_email_batch('00000000-0000-4000-b126-000000000001');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b126-000000000001' and kind = 'new_request'), 1::bigint, 'target pauses dispatch');

set local role authenticated;
select lives_ok($$update public.request_responses set status = 'withdrawn' where donor_id = auth.uid()$$, 'donor withdraws');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b126-000000000001')$$, 'withdrawal revokes contact');
reset role;
select blood_private.dispatch_email_batch('00000000-0000-4000-b126-000000000001');
select blood_private.dispatch_email_batch('00000000-0000-4000-b126-000000000001');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b126-000000000001' and kind = 'new_request' and recipient_id = '00000000-0000-4000-a126-000000000002'), 1::bigint, 'resume queues the next donor once');

set local role authenticated;
select lives_ok($$update public.request_responses set status = 'accepted' where donor_id = auth.uid()$$, 'eligible donor re-accepts');
select lives_ok($$update public.request_responses set status = 'accepted' where donor_id = auth.uid()$$, 'same-status retry succeeds');
select is((select count(*) from public.request_responses where donor_id = auth.uid()), 1::bigint, 're-acceptance reuses the response');
reset role;
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b126-000000000001' and kind = 'accepted'), 2::bigint, 'only actual acceptance transitions emit events');
select is((select count(*) from blood_mail_private.alerts where request_id = '00000000-0000-4000-b126-000000000001' and kind = 'withdrawn'), 1::bigint, 'withdrawal emits one event');
select * from finish();
rollback;
