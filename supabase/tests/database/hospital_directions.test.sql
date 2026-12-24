begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(not has_function_privilege('anon','public.get_accepted_hospital_destination(uuid)','EXECUTE'), 'anonymous denied');
select set_config('test.city',(select id::text from public.cities where name='Karachi'),true);
insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a088-000000000001','donor@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a088-000000000002','owner@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a088-000000000003','other@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name) select id,'Synthetic' from auth.users where id::text like '00000000-0000-4000-a088-%';
insert into public.donors(profile_id,blood_group,city_id) values
 ('00000000-0000-4000-a088-000000000001','O+',current_setting('test.city')::smallint);
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone,hospital_latitude,hospital_longitude,hospital_pin_confirmed)
 values ('00000000-0000-4000-b088-000000000001','00000000-0000-4000-a088-000000000002','O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000',24,67,true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000001","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_accepted_hospital_destination('00000000-0000-4000-b088-000000000001')$$,'no destination before acceptance');
insert into public.request_responses(request_id,donor_id) values ('00000000-0000-4000-b088-000000000001',auth.uid());
select is((select hospital_latitude from public.get_accepted_hospital_destination('00000000-0000-4000-b088-000000000001')),24::double precision,'accepted donor sees pin');
update public.request_responses set status='withdrawn' where donor_id=auth.uid();
select is_empty($$select * from public.get_accepted_hospital_destination('00000000-0000-4000-b088-000000000001')$$,'withdrawal revokes pin');
update public.request_responses set status='accepted' where donor_id=auth.uid();
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000003","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_accepted_hospital_destination('00000000-0000-4000-b088-000000000001')$$,'other user cannot see pin');
reset role;
update public.blood_requests set status='cancelled' where id='00000000-0000-4000-b088-000000000001';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a088-000000000001","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_accepted_hospital_destination('00000000-0000-4000-b088-000000000001')$$,'final status revokes pin');
reset role;
select * from finish();
rollback;
