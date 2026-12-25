begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city',(select id::text from public.cities where name='Karachi'),true);
insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a051-000000000001','donor@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a051-000000000002','owner@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a051-000000000003','other@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name) select id,'Synthetic' from auth.users where id::text like '00000000-0000-4000-a051-%';
insert into public.donors(profile_id,blood_group,city_id) values
 ('00000000-0000-4000-a051-000000000001','O+',current_setting('test.city')::smallint);
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 values ('00000000-0000-4000-b051-000000000001','00000000-0000-4000-a051-000000000002','O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000');
select is((select count(*) from public.notifications where channel='in_app' and kind='new_request' and request_id='00000000-0000-4000-b051-000000000001'),1::bigint,'matching donor gets inbox entry');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a051-000000000003","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.notifications where channel='in_app'$$,'other user cannot read inbox');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a051-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$update public.notifications set status='read' where channel='in_app'$$,'recipient marks inbox read');
select is((select status from public.notifications where channel='in_app'),'read','read persisted');
insert into public.request_responses(request_id,donor_id) values ('00000000-0000-4000-b051-000000000001',auth.uid());
reset role;
select is((select count(*) from public.notifications where channel='in_app' and kind='accepted' and recipient_id='00000000-0000-4000-a051-000000000002'),1::bigint,'owner gets acceptance event');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a051-000000000001","role":"authenticated"}',true);
set local role authenticated;
update public.request_responses set status='withdrawn' where request_id='00000000-0000-4000-b051-000000000001' and donor_id=auth.uid();
update public.request_responses set status='withdrawn' where request_id='00000000-0000-4000-b051-000000000001' and donor_id=auth.uid();
reset role;
select is((select count(*) from public.notifications where channel='in_app' and kind='withdrawn' and recipient_id='00000000-0000-4000-a051-000000000002'),1::bigint,'withdrawal retry creates one owner event');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a051-000000000001","role":"authenticated"}',true);
set local role authenticated;
update public.request_responses set status='accepted' where request_id='00000000-0000-4000-b051-000000000001' and donor_id=auth.uid();
reset role;
select is((select count(*) from public.notifications where channel='in_app' and kind='accepted' and recipient_id='00000000-0000-4000-a051-000000000002'),2::bigint,'fresh re-acceptance creates one new owner event');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a051-000000000002","role":"authenticated"}',true);
set local role authenticated;
update public.blood_requests set status='cancelled' where id='00000000-0000-4000-b051-000000000001';
reset role;
select is((select count(*) from public.notifications where channel='in_app' and kind='cancelled' and recipient_id='00000000-0000-4000-a051-000000000001'),1::bigint,'accepted donor receives cancellation');
select is((select count(*) from public.notifications where channel='in_app' and kind='cancelled' and recipient_id='00000000-0000-4000-a051-000000000003'),0::bigint,'unrelated user receives no cancellation');
select * from finish();
rollback;
