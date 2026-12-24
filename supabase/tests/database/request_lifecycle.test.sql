begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users(id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a027-000000000001', 'owner@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a027-000000000002', 'other@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name, phone) values
 ('00000000-0000-4000-a027-000000000001', 'Synthetic Owner', '+923001270001'),
 ('00000000-0000-4000-a027-000000000002', 'Synthetic Other', '+923001270002');
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone, needed_by)
 values ('00000000-0000-4000-b027-000000000001', '00000000-0000-4000-a027-000000000001', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923001270001', now()+interval '2 hours');
select set_config('test.original_deadline', (select expires_at::text from public.blood_requests where id='00000000-0000-4000-b027-000000000001'), true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a027-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 1)$$, '42501', null, 'non-owner cannot extend');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a027-000000000001","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 25)$$, '23514', null, 'over 24 hours denied');
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 0)$$, '23514', null, 'zero hours denied');
select throws_ok($$update public.blood_requests set needed_by=now()+interval '5 hours' where id='00000000-0000-4000-b027-000000000001'$$, '42501', null, 'direct deadline edit denied');
select is(public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 3),
 current_setting('test.original_deadline')::timestamptz + interval '3 hours', 'extension adds requested time');
select is((select needed_by from public.blood_requests where id='00000000-0000-4000-b027-000000000001'),
 current_setting('test.original_deadline')::timestamptz + interval '3 hours', 'blocking deadline moves with expiry');
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 1)$$, '42501', null, 'second extension denied');
select lives_ok($$update public.blood_requests set status='fulfilled' where id='00000000-0000-4000-b027-000000000001'$$, 'owner can fulfil');
select throws_ok($$update public.blood_requests set status='cancelled' where id='00000000-0000-4000-b027-000000000001'$$, '23514', null, 'final status cannot change');
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 1)$$, '42501', null, 'final request cannot extend');
reset role;
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone)
 values ('00000000-0000-4000-b027-000000000002', '00000000-0000-4000-a027-000000000001', 'O+',
 current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923001270001');
update public.blood_requests set created_at=now()-interval '2 hours', expires_at=now() where id='00000000-0000-4000-b027-000000000002';
set local role authenticated;
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000002', 1)$$, '42501', null, 'exact expiry denies extension');
select throws_ok($$update public.blood_requests set status='fulfilled' where id='00000000-0000-4000-b027-000000000002'$$, '23514', null, 'expired request cannot be fulfilled');
reset role;
select blood_private.expire_blood_requests();
select is((select status::text from public.blood_requests where id='00000000-0000-4000-b027-000000000002'),
 'expired', 'expiry job records the final state');
select blood_private.expire_blood_requests();
select is((select status::text from public.blood_requests where id='00000000-0000-4000-b027-000000000002'),
 'expired', 'expiry job is repeatable');
set local role anon;
select throws_ok($$select public.extend_my_blood_request('00000000-0000-4000-b027-000000000001', 1)$$, '42501', null, 'anonymous extension denied');
reset role;
select * from finish();
rollback;
