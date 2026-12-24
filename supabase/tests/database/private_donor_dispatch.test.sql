-- #89: private tables and owner-only approximate pin management.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a089-000000000001', 'dispatch-one@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a089-000000000002', 'dispatch-two@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a089-000000000003', 'dispatch-other@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, full_name) select id, 'Synthetic donor' from auth.users
 where id in ('00000000-0000-4000-a089-000000000001', '00000000-0000-4000-a089-000000000002', '00000000-0000-4000-a089-000000000003');
insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a089-000000000001', 'O+', current_setting('test.city')::smallint),
 ('00000000-0000-4000-a089-000000000002', 'O+', current_setting('test.city')::smallint);

select ok(not has_schema_privilege('authenticated', 'blood_private', 'USAGE'), 'users cannot access private schema');
select ok(not has_schema_privilege('anon', 'blood_private', 'USAGE'), 'anonymous users cannot access private schema');
select ok((select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='blood_private' and c.relkind='r'), 'all private tables have RLS');
select ok(not has_function_privilege('anon', 'public.set_my_donor_area_pin(double precision,double precision,boolean)', 'EXECUTE'), 'anonymous users cannot save a pin');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a089-000000000001","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select * from blood_private.donor_area_pins$$, '42501', null, 'direct pin reads denied');
select throws_ok($$select * from blood_private.dispatch_jobs$$, '42501', null, 'direct job reads denied');
select throws_ok($$select * from blood_private.dispatch_progress$$, '42501', null, 'direct progress reads denied');
select throws_ok($$select public.set_my_donor_area_pin(24, 67, false)$$, '23514', null, 'confirmation required');
select throws_ok($$select public.set_my_donor_area_pin(91, 67, true)$$, '23514', null, 'invalid coordinates rejected');
select lives_ok($$select public.set_my_donor_area_pin(24.12345, 67.98765, true)$$, 'donor saves approximate pin');
select is((select latitude from public.get_my_donor_area_pin()), 24.12::double precision, 'latitude rounded');
select is((select longitude from public.get_my_donor_area_pin()), 67.99::double precision, 'longitude rounded');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a089-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is_empty($$select * from public.get_my_donor_area_pin()$$, 'other donor cannot read first pin');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a089-000000000003","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.set_my_donor_area_pin(24, 67, true)$$, '42501', null, 'non-donor cannot save a pin');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a089-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$update public.donors set area='Changed landmark' where profile_id=auth.uid()$$, 'donor changes area');
select is_empty($$select * from public.get_my_donor_area_pin()$$, 'changed area invalidates old pin');
select lives_ok($$select public.set_my_donor_area_pin(24, 67, true)$$, 'pin can be reconfirmed');
select lives_ok($$select public.set_my_donor_area_pin(null, null, false)$$, 'donor can remove pin');
select is_empty($$select * from public.get_my_donor_area_pin()$$, 'removed pin is absent');
reset role;

select ok(not has_function_privilege('authenticated', 'public.claim_dispatch_job(uuid,uuid)', 'EXECUTE'), 'users cannot claim jobs');
select ok(not has_function_privilege('anon', 'public.read_dispatch_progress(uuid)', 'EXECUTE'), 'anonymous users cannot read progress');
select ok(not has_function_privilege('authenticated', 'public.dispatch_request_snapshot(uuid)', 'EXECUTE'), 'users cannot read worker snapshots');
select ok(not has_function_privilege('authenticated', 'public.dispatch_candidate_page(uuid,uuid,integer)', 'EXECUTE'), 'users cannot browse candidates');
select ok(not has_function_privilege('anon', 'public.read_dispatch_job(uuid,uuid)', 'EXECUTE'), 'anonymous users cannot read jobs');
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone,
  units_needed, hospital_latitude, hospital_longitude, hospital_pin_confirmed)
values ('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000003', 'O+',
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923000000000', 1, 24, 67, true);
set local role service_role;
select is((public.dispatch_request_snapshot('00000000-0000-4000-b089-000000000001')->>'units')::integer, 1, 'worker reads target');
select is((select count(*) from public.dispatch_candidate_page('00000000-0000-4000-b089-000000000001', null, 200)), 2::bigint, 'worker reads matching candidates');
select is((select count(*) from public.dispatch_candidate_page('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001', 1)), 1::bigint, 'candidate pagination advances');
select is(public.save_dispatch_progress('00000000-0000-4000-b089-000000000001', null, '{"area":0}'), 0::bigint, 'initial progress saved');
select is(public.save_dispatch_progress('00000000-0000-4000-b089-000000000001', 0, '{"area":1}'), 1::bigint, 'progress advances');
select is(public.save_dispatch_progress('00000000-0000-4000-b089-000000000001', 0, '{"area":2}'), null::bigint, 'stale cursor rejected');
select is((select version from public.read_dispatch_progress('00000000-0000-4000-b089-000000000001')), 1::bigint, 'progress version readable by worker');
select set_config('test.lease', public.claim_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001')::text, true);
select ok(current_setting('test.lease') is not null, 'worker leases eligible job');
select is(public.claim_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001'), null::uuid, 'duplicate lease denied');
select is(public.finish_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001',
  current_setting('test.lease')::uuid, 'accepted'), true, 'provider acceptance recorded');
select is((select status from public.read_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001')), 'accepted', 'worker reads terminal job');
select is(public.claim_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000001'), null::uuid, 'accepted job cannot be resent');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a089-000000000002","role":"authenticated"}', true);
set local role authenticated;
insert into public.request_responses (request_id, donor_id) values ('00000000-0000-4000-b089-000000000001', auth.uid());
reset role;
set local role service_role;
select is(public.claim_dispatch_job('00000000-0000-4000-b089-000000000001', '00000000-0000-4000-a089-000000000002'), null::uuid, 'target reached prevents new leases');
reset role;
select * from finish();
rollback;
