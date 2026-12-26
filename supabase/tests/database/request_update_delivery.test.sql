begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a052-000000000001','owner@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a052-000000000002','donor@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name) values
 ('00000000-0000-4000-a052-000000000001','Synthetic Owner'),
 ('00000000-0000-4000-a052-000000000002','Synthetic Donor');
insert into public.donors(profile_id,blood_group,city_id) select
 '00000000-0000-4000-a052-000000000002','O+',id from public.cities where name='Karachi';
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 select '00000000-0000-4000-b052-000000000001','00000000-0000-4000-a052-000000000001',
 'O+',id,'Synthetic Hospital','normal','+923000000000' from public.cities where name='Karachi';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a052-000000000002","role":"authenticated"}',true);
set local role authenticated;
insert into public.request_responses(request_id,donor_id) values
 ('00000000-0000-4000-b052-000000000001',auth.uid());
select throws_ok($$select public.edit_my_blood_request('00000000-0000-4000-b052-000000000001',2::smallint,null,'', '+923000000000')$$,
 '42501',null,'non-owner edit denied');
select throws_ok($$update public.blood_requests set units_needed=2 where id='00000000-0000-4000-b052-000000000001'$$,
 '42501',null,'direct units update denied');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a052-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$select public.edit_my_blood_request('00000000-0000-4000-b052-000000000001',2::smallint,null,'Directions', '+923000000001')$$,
 'owner edits active request');
reset role;
select is((select units_needed from public.blood_requests where id='00000000-0000-4000-b052-000000000001'),2::smallint,'units saved');
select is((select count(*) from public.notifications where kind='updated' and recipient_id='00000000-0000-4000-a052-000000000002'),1::bigint,'accepted donor gets one update');
select is((select count(*) from blood_mail_private.alerts where kind='updated' and recipient_id='00000000-0000-4000-a052-000000000002'),1::bigint,'accepted donor gets one private delivery event');
select set_config('test.update_alert', (select id::text from blood_mail_private.alerts where kind='updated'
  and recipient_id='00000000-0000-4000-a052-000000000002'), true);
update public.donors set available=false where profile_id='00000000-0000-4000-a052-000000000002';
set local role service_role;
select is(public.claim_blood_email(current_setting('test.update_alert')::uuid)->'event'->>'type','updated',
  'accepted-request email can be claimed even when availability is off');
select is(public.claim_blood_email(current_setting('test.update_alert')::uuid),null::jsonb,'same event cannot be claimed twice');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a052-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$select public.edit_my_blood_request('00000000-0000-4000-b052-000000000001',2::smallint,null,'Directions', '+923000000001')$$,'unchanged retry succeeds');
reset role;
select is((select count(*) from blood_mail_private.alerts where kind='updated' and recipient_id='00000000-0000-4000-a052-000000000002'),1::bigint,'unchanged retry does not duplicate delivery event');
set local role authenticated;
select public.edit_my_blood_request('00000000-0000-4000-b052-000000000001',3::smallint,null,'Directions', '+923000000001');
reset role;
select set_config('test.stale_alert', (select id::text from blood_mail_private.alerts where kind='updated'
  and recipient_id='00000000-0000-4000-a052-000000000002' and status='queued'), true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a052-000000000002","role":"authenticated"}',true);
set local role authenticated;
update public.request_responses set status='withdrawn' where request_id='00000000-0000-4000-b052-000000000001' and donor_id=auth.uid();
reset role;
set local role service_role;
select is(public.claim_blood_email(current_setting('test.stale_alert')::uuid),null::jsonb,'withdrawal blocks delivery of pending request update');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a052-000000000001","role":"authenticated"}',true);
set local role authenticated;
update public.blood_requests set status='cancelled' where id='00000000-0000-4000-b052-000000000001';
select throws_ok($$select public.edit_my_blood_request('00000000-0000-4000-b052-000000000001',3::smallint,null,'', '+923000000001')$$,
 '42501',null,'final request cannot be edited');
reset role;
select * from finish();
rollback;
