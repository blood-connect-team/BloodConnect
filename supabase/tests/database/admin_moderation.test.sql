begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a033-000000000001', 'mod-admin@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a033-000000000002', 'mod-donor@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a033-000000000003', 'mod-owner@example.test', now(), 'authenticated', 'authenticated');

insert into public.profiles (id, full_name, role) values
 ('00000000-0000-4000-a033-000000000001', 'Synthetic Admin', 'admin'),
 ('00000000-0000-4000-a033-000000000002', 'Synthetic Donor', 'user'),
 ('00000000-0000-4000-a033-000000000003', 'Synthetic Requester', 'user');

insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a033-000000000002', 'O+', current_setting('test.city')::smallint);

insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone) values
 ('00000000-0000-4000-b033-000000000001', '00000000-0000-4000-a033-000000000003', 'O+',
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'high', '+923000000000');

select is((select blood_component::text from public.blood_requests where id = '00000000-0000-4000-b033-000000000001'), 'not_sure', 'legacy request default is preserved');

-- Donor submits a report; request is initially visible in matching.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a033-000000000002","role":"authenticated"}', true);
insert into public.reports (id, request_id, reporter_id, reason, details) values
 ('00000000-0000-4000-c033-000000000001', '00000000-0000-4000-b033-000000000001', auth.uid(), 'fake_request', 'Test report');
select is((select count(*) from public.get_active_requests_for_me()), 1::bigint, 'unhidden request visible to donor');
select is((select blood_component::text from public.get_active_requests_for_me() where id='00000000-0000-4000-b033-000000000001'), 'not_sure', 'moderated matching retains the blood component');

-- Normal user cannot read audit logs, list moderation reports, or moderate.
select is((select count(*) from public.admin_audit_logs), 0::bigint, 'non-admin sees no audit logs');
select throws_ok($$select * from public.list_moderation_reports(null)$$, '42501', null, 'non-admin cannot list moderation queue');
select throws_ok(
  $$select public.moderate_reported_request('00000000-0000-4000-c033-000000000001', 'hide_request', 'test')$$,
  '42501', null, 'non-admin cannot moderate'
);
reset role;

-- Admin can list queue, hide request, and write audit log.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a033-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.list_moderation_reports('open')), 1::bigint, 'admin sees open report');
select is(
  (public.moderate_reported_request('00000000-0000-4000-c033-000000000001', 'hide_request', 'Confirmed spam')->>'action'),
  'hide_request', 'admin hides reported request'
);
select is((select count(*) from public.admin_audit_logs where action = 'hide_request'), 1::bigint, 'audit log recorded');
reset role;

select is((select is_hidden from public.blood_requests where id = '00000000-0000-4000-b033-000000000001'), true, 'request marked hidden');
select is((select status from public.reports where id = '00000000-0000-4000-c033-000000000001'), 'actioned', 'report marked actioned');

-- Donor no longer sees hidden request in matching.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a033-000000000002","role":"authenticated"}', true);
select is((select count(*) from public.get_active_requests_for_me()), 0::bigint, 'hidden request excluded from donor matching');
reset role;

select * from finish();
rollback;
