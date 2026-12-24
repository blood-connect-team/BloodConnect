-- #55: only the request owner can confirm a donation, with a private audit trail.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select ok(not has_function_privilege('anon', 'public.confirm_donation(uuid, text)', 'EXECUTE'), 'anon cannot confirm donations');
select ok(not has_function_privilege('anon', 'public.get_my_donation_confirmations()', 'EXECUTE'), 'anon cannot read own confirmations');
select ok(not has_function_privilege('anon', 'public.get_my_request_donation_status(uuid)', 'EXECUTE'), 'anon cannot read request status');
select ok(has_function_privilege('authenticated', 'public.confirm_donation(uuid, text)', 'EXECUTE'), 'signed-in users can call confirm_donation');
select ok(has_function_privilege('authenticated', 'public.get_my_donation_confirmations()', 'EXECUTE'), 'signed-in users can call get_my_donation_confirmations');
select ok(has_function_privilege('authenticated', 'public.get_my_request_donation_status(uuid)', 'EXECUTE'), 'signed-in users can call get_my_request_donation_status');
select ok(not has_table_privilege('authenticated', 'blood_private.donation_confirmations', 'SELECT'), 'browser cannot read the audit table');
select ok(not has_table_privilege('authenticated', 'blood_private.donation_confirmations', 'INSERT'), 'browser cannot write the audit table');
select ok(not has_table_privilege('service_role', 'blood_private.donation_confirmations', 'SELECT'), 'service role cannot read the audit table');
select ok((select relrowsecurity from pg_class where oid = 'blood_private.donation_confirmations'::regclass), 'audit table has RLS enabled');
select is((select count(*)::int from pg_proc, unnest(proallargtypes) as arg
  where oid = 'public.get_my_donation_confirmations()'::regprocedure), 3,
  'donor confirmation view returns only response, outcome and time');
select ok((select pg_get_function_result('public.get_my_donation_confirmations()'::regprocedure)
  !~* 'phone|name|requester|donor_id|request_id|count|rank'),
  'donor confirmation view exposes no identity, contact or ranking fields');

select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a055-000000000001', 'owner@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a055-000000000002', 'first@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a055-000000000003', 'second@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a055-000000000004', 'other@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name, phone) values
 ('00000000-0000-4000-a055-000000000001', 'Synthetic Owner', '+923001550001'),
 ('00000000-0000-4000-a055-000000000002', 'Synthetic First', '+923001550002'),
 ('00000000-0000-4000-a055-000000000003', 'Synthetic Second', '+923001550003'),
 ('00000000-0000-4000-a055-000000000004', 'Synthetic Other', '+923001550004');
insert into public.donors(profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a055-000000000002', 'O+', current_setting('test.city')::smallint),
 ('00000000-0000-4000-a055-000000000003', 'O+', current_setting('test.city')::smallint),
 ('00000000-0000-4000-a055-000000000004', 'O+', current_setting('test.city')::smallint);
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone, units_needed) values
 ('00000000-0000-4000-b055-000000000001', '00000000-0000-4000-a055-000000000001', 'O+',
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'high', '+923001550001', 2),
 ('00000000-0000-4000-b055-000000000002', '00000000-0000-4000-a055-000000000004', 'O+',
  current_setting('test.city')::smallint, 'Synthetic Other Hospital', 'high', '+923001550004', 1);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000002","role":"authenticated"}', true);
insert into public.request_responses(id, request_id, donor_id) values
 ('00000000-0000-4000-c055-000000000001', '00000000-0000-4000-b055-000000000001', '00000000-0000-4000-a055-000000000002');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000003","role":"authenticated"}', true);
insert into public.request_responses(id, request_id, donor_id) values
 ('00000000-0000-4000-c055-000000000002', '00000000-0000-4000-b055-000000000001', '00000000-0000-4000-a055-000000000003');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000002","role":"authenticated"}', true);
insert into public.request_responses(id, request_id, donor_id) values
 ('00000000-0000-4000-c055-000000000003', '00000000-0000-4000-b055-000000000002', '00000000-0000-4000-a055-000000000002');

-- Donors and unrelated users cannot confirm anyone's donation.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000002","role":"authenticated"}', true);
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000001', 'donated')$$,
  '42501', null, 'donor cannot confirm their own response');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000004","role":"authenticated"}', true);
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000001', 'donated')$$,
  '42501', null, 'owner of another request cannot confirm this response');
select is_empty($$select * from public.get_my_donation_confirmations()$$, 'no confirmations before any are recorded');
select is_empty($$select * from public.get_my_request_donation_status('00000000-0000-4000-b055-000000000001')$$,
  'non-owner gets no request confirmation status');
reset role;

-- Invalid outcomes and non-accepted responses are rejected.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000001","role":"authenticated"}', true);
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000001', 'accepted')$$,
  '22023', null, 'invalid outcome is rejected');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000003","role":"authenticated"}', true);
update public.request_responses set status = 'withdrawn' where id = '00000000-0000-4000-c055-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000001","role":"authenticated"}', true);
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000002', 'donated')$$,
  '23514', null, 'withdrawn response cannot be confirmed');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000003","role":"authenticated"}', true);
update public.request_responses set status = 'accepted' where id = '00000000-0000-4000-c055-000000000002';

-- Owner confirms one Donated and one Did not come; nothing is auto-fulfilled.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000001","role":"authenticated"}', true);
select is((select outcome from public.confirm_donation('00000000-0000-4000-c055-000000000001', 'donated')),
  'donated', 'owner records Donated');
select is((select donated_count from public.confirm_donation('00000000-0000-4000-c055-000000000002', 'did_not_come')),
  1, 'Did not come does not add to the donated count');
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000002', 'donated')$$,
  '23505', null, 'a response cannot be confirmed twice');
reset role;
select is((select count(*)::int from blood_private.donation_confirmations
  where confirmed_by = '00000000-0000-4000-a055-000000000001'), 2, 'audit records who confirmed both actions');
select is((select status from public.blood_requests where id = '00000000-0000-4000-b055-000000000001'),
  'active'::public.request_status, 'confirmation never fulfils the request automatically');
set local role authenticated;
select is((select count(*)::int from public.get_my_request_donation_status('00000000-0000-4000-b055-000000000001')
  where outcome = 'did_not_come'), 1, 'owner sees Did not come status');
select is((select confirmed_by from public.get_my_request_donation_status('00000000-0000-4000-b055-000000000001')
  where outcome = 'donated'), '00000000-0000-4000-a055-000000000001', 'owner sees who recorded the confirmation');
reset role;

-- Donor sees only their own confirmation outcome, without requester or contact data.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.get_my_donation_confirmations()), 1, 'first donor sees one confirmation');
select is((select outcome from public.get_my_donation_confirmations()), 'donated', 'first donor sees Donated');
select is((select response_id from public.get_my_donation_confirmations()),
  '00000000-0000-4000-c055-000000000001', 'status is tied to the donor response');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000003","role":"authenticated"}', true);
select is((select outcome from public.get_my_donation_confirmations()), 'did_not_come', 'second donor sees Did not come');
reset role;

-- Reaching the requested units prompts consideration of fulfilment, without changing status.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000004","role":"authenticated"}', true);
insert into public.request_responses(id, request_id, donor_id) values
 ('00000000-0000-4000-c055-000000000004', '00000000-0000-4000-b055-000000000001', '00000000-0000-4000-a055-000000000004');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a055-000000000001","role":"authenticated"}', true);
select is((select consider_fulfilment from public.confirm_donation('00000000-0000-4000-c055-000000000004', 'donated')),
  true, 'owner is prompted to consider fulfilment at requested units');
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000004', 'did_not_come')$$,
  '23505', null, 'no second audit row for the same response');
select is((select status from public.blood_requests where id = '00000000-0000-4000-b055-000000000001'),
  'active'::public.request_status, 'request remains active for the owner to decide');
reset role;
select is((select count(*)::int from blood_private.donation_confirmations
  where request_id = '00000000-0000-4000-b055-000000000001'), 3, 'one audit row per confirmed response');

-- Deleting the request removes its audit rows; nothing is reconstructed.
delete from public.blood_requests where id = '00000000-0000-4000-b055-000000000001';
select is((select count(*)::int from blood_private.donation_confirmations), 0,
  'deleting a request removes all its confirmations');
set local role authenticated;
select is_empty($$select * from public.get_my_donation_confirmations()$$, 'deleted confirmation is not reconstructed');
reset role;

set local role anon;
select throws_ok($$select * from public.confirm_donation('00000000-0000-4000-c055-000000000003', 'donated')$$,
  '42501', null, 'anonymous confirmation denied');
select throws_ok($$select * from blood_private.donation_confirmations$$, '42501', null, 'anonymous audit read denied');
reset role;
select * from finish();
rollback;
