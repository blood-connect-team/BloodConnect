-- #37: donor response history privacy and removed-request fallback. All fixtures roll back.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select set_config('test.karachi', (select id::text from public.cities where name = 'Karachi'), true);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-4000-a037-000000000001', 'history-r1@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a037-000000000002', 'history-r2@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a037-000000000003', 'history-r3@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a037-000000000004', 'history-d1@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a037-000000000005', 'history-d2@example.test', now(), 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, phone) values
  ('00000000-0000-4000-a037-000000000001', 'Synthetic Requester One', '+923000370001'),
  ('00000000-0000-4000-a037-000000000002', 'Synthetic Requester Two', '+923000370002'),
  ('00000000-0000-4000-a037-000000000003', 'Synthetic Requester Three', '+923000370003'),
  ('00000000-0000-4000-a037-000000000004', 'Synthetic Donor One', '+923000370004'),
  ('00000000-0000-4000-a037-000000000005', 'Synthetic Donor Two', '+923000370005');

insert into public.donors (profile_id, blood_group, city_id) values
  ('00000000-0000-4000-a037-000000000004', 'O+', current_setting('test.karachi')::smallint),
  ('00000000-0000-4000-a037-000000000005', 'B+', current_setting('test.karachi')::smallint);

insert into public.blood_requests
  (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone, notes, patient_reference)
values
  ('00000000-0000-4000-b037-000000000001', '00000000-0000-4000-a037-000000000001', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital One', 'high', '+923000370001', 'Synthetic private note', 'Synthetic private ref'),
  ('00000000-0000-4000-b037-000000000002', '00000000-0000-4000-a037-000000000001', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Two', 'high', '+923000370001', 'Synthetic second note', null),
  ('00000000-0000-4000-b037-000000000003', '00000000-0000-4000-a037-000000000001', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Three', 'high', '+923000370001', null, null),
  ('00000000-0000-4000-b037-000000000004', '00000000-0000-4000-a037-000000000002', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Four', 'high', '+923000370002', null, null),
  ('00000000-0000-4000-b037-000000000005', '00000000-0000-4000-a037-000000000002', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Five', 'high', '+923000370002', null, null),
  ('00000000-0000-4000-b037-000000000006', '00000000-0000-4000-a037-000000000003', 'O+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Six', 'high', '+923000370003', null, null),
  ('00000000-0000-4000-b037-000000000007', '00000000-0000-4000-a037-000000000001', 'B+', current_setting('test.karachi')::smallint, 'Synthetic Hospital Seven', 'normal', '+923000370001', null, null);

-- Donor one responds to six O+ requests; donor two responds to the B+ request.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000004","role":"authenticated"}', true);
set local role authenticated;
insert into public.request_responses (request_id, donor_id, status) values
  ('00000000-0000-4000-b037-000000000001', auth.uid(), 'accepted'),
  ('00000000-0000-4000-b037-000000000002', auth.uid(), 'accepted'),
  ('00000000-0000-4000-b037-000000000003', auth.uid(), 'accepted'),
  ('00000000-0000-4000-b037-000000000004', auth.uid(), 'accepted'),
  ('00000000-0000-4000-b037-000000000005', auth.uid(), 'accepted'),
  ('00000000-0000-4000-b037-000000000006', auth.uid(), 'accepted');
update public.request_responses set status = 'withdrawn'
  where donor_id = auth.uid() and request_id = '00000000-0000-4000-b037-000000000002';
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000005","role":"authenticated"}', true);
set local role authenticated;
insert into public.request_responses (request_id, donor_id, status)
values ('00000000-0000-4000-b037-000000000007', auth.uid(), 'accepted');
reset role;

-- Final, elapsed, removed and deleted-requester fixtures (table owner; all rolled back).
update public.blood_requests set status = 'fulfilled' where id = '00000000-0000-4000-b037-000000000003';
update public.blood_requests set needed_by = now() - interval '1 minute' where id = '00000000-0000-4000-b037-000000000004';
delete from public.blood_requests where id = '00000000-0000-4000-b037-000000000005';
insert into public.notifications (id, recipient_id, request_id, channel, kind, status)
values ('00000000-0000-4000-c037-000000000001', '00000000-0000-4000-a037-000000000004',
        '00000000-0000-4000-b037-000000000006', 'in_app', 'request_accepted', 'sent');
delete from auth.users where id = '00000000-0000-4000-a037-000000000003';

select ok(
  (select request_id from public.notifications where id = '00000000-0000-4000-c037-000000000001') is null,
  'deleted requester reference is cleared from retained notifications'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000004","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.get_my_response_history()), 6, 'donor sees all six own response rows');
select is((select count(*)::int from public.get_my_response_history() where response_status = 'accepted'), 5, 'accepted self-reported responses are counted only for this donor');
select is((select count(*)::int from public.get_my_response_history() where response_status = 'withdrawn'), 1, 'withdrawn response is retained for the donor');
select is((select count(*)::int from public.get_my_response_history() where responded_at is null), 0, 'every row includes a response date');

select results_eq(
  $$ select request_status, response_status::text, hospital_name, city, blood_group::text
     from public.get_my_response_history()
     where request_id = '00000000-0000-4000-b037-000000000001' $$,
  $$ values ('active'::text, 'accepted'::text, 'Synthetic Hospital One'::text, 'Karachi'::text, 'O+'::text) $$,
  'active accepted summary shows request, city, group and statuses'
);
select results_eq(
  $$ select request_status, response_status::text
     from public.get_my_response_history()
     where request_id = '00000000-0000-4000-b037-000000000002' $$,
  $$ values ('active'::text, 'withdrawn'::text) $$,
  'withdrawn response remains visible with its self-reported status'
);
select is((select request_status from public.get_my_response_history() where request_id = '00000000-0000-4000-b037-000000000003'), 'fulfilled', 'final fulfilled request status is shown');
select is((select request_status from public.get_my_response_history() where request_id = '00000000-0000-4000-b037-000000000004'), 'expired', 'elapsed active request is reported as expired');
select is(
  (select count(*)::int from public.get_my_response_history()
   where request_status = 'removed' and request_id is null
     and hospital_name is null and city is null and blood_group is null),
  2,
  'removed request and deleted requester rows use only the Request removed fallback'
);

select is(
  (select array_agg(distinct k order by k)
   from public.get_my_response_history() h, jsonb_object_keys(to_jsonb(h)) k),
  array['blood_group', 'city', 'hospital_name', 'request_id', 'request_status', 'responded_at', 'response_id', 'response_status']::text[],
  'history returns only the agreed non-identifying summary columns'
);
select is_empty(
  $$ select 1 from public.get_my_response_history() h
     where to_jsonb(h)::text like '%Synthetic private note%'
        or to_jsonb(h)::text like '%Synthetic private ref%'
        or to_jsonb(h)::text like '%+923000370001%'
        or to_jsonb(h)::text like '%Synthetic Requester%' $$,
  'history never exposes notes, private references, requester phones or names'
);

select is((select count(*)::int from public.get_request_contacts('00000000-0000-4000-b037-000000000001')), 1,
  'active accepted request still has contacts on the dashboard path');
select is_empty($$ select * from public.get_request_contacts('00000000-0000-4000-b037-000000000002') $$, 'withdrawn response exposes no contacts');
select is_empty($$ select * from public.get_request_contacts('00000000-0000-4000-b037-000000000003') $$, 'fulfilled request exposes no contacts');
select is_empty($$ select * from public.get_request_contacts('00000000-0000-4000-b037-000000000004') $$, 'expired request exposes no contacts');
select is_empty($$ select * from public.get_request_contacts('00000000-0000-4000-b037-000000000005') $$, 'removed request exposes no contacts');
select is_empty($$ select * from public.get_request_contacts('00000000-0000-4000-b037-000000000006') $$, 'deleted requester request exposes no contacts');

select throws_ok(
  $$ update public.request_responses set request_id = null where donor_id = auth.uid() $$,
  '42501', null, 'donor cannot write request_id directly'
);
select throws_ok(
  $$ update public.request_responses set status = 'donated' where donor_id = auth.uid() and request_id is null $$,
  '42501', null, 'donor cannot assert a donated response on a removed request'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000005","role":"authenticated"}', true);
set local role authenticated;
select results_eq(
  $$ select hospital_name, response_status::text, request_status from public.get_my_response_history() $$,
  $$ values ('Synthetic Hospital Seven'::text, 'accepted'::text, 'active'::text) $$,
  'another donor sees only their own response row'
);
select is_empty(
  $$ select * from public.get_my_response_history() where hospital_name = 'Synthetic Hospital One' $$,
  'another donor cannot see the first donor rows'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a037-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is_empty($$ select * from public.get_my_response_history() $$, 'requester gets no donor response history');
reset role;

set local role anon;
select throws_ok($$ select * from public.get_my_response_history() $$, '42501', null, 'anonymous visitor cannot read donor history');
reset role;

-- Deleting a donor account removes their retained responses.
delete from auth.users where id = '00000000-0000-4000-a037-000000000005';
select is(
  (select count(*)::int from public.request_responses where donor_id = '00000000-0000-4000-a037-000000000005'),
  0,
  'deleted donor response rows are not retained'
);

select * from finish();
rollback;
