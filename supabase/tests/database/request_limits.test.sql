begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city',(select id::text from public.cities where name='Karachi'),true);
insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a032-000000000001','owner@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name) values ('00000000-0000-4000-a032-000000000001','Synthetic Owner');
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 select ('00000000-0000-4000-b032-'||lpad(n::text,12,'0'))::uuid,'00000000-0000-4000-a032-000000000001',
 'O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000' from generate_series(1,3) n;
select throws_ok($$insert into public.blood_requests(requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 values ('00000000-0000-4000-a032-000000000001','O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000')$$,
 'P0001',null,'fourth active request denied');
update public.blood_requests set status='cancelled' where requester_id='00000000-0000-4000-a032-000000000001';
insert into public.blood_requests(requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 select '00000000-0000-4000-a032-000000000001','O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000' from generate_series(1,2);
update public.blood_requests set status='cancelled' where status='active' and requester_id='00000000-0000-4000-a032-000000000001';
select throws_ok($$insert into public.blood_requests(requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 values ('00000000-0000-4000-a032-000000000001','O+',current_setting('test.city')::smallint,'Synthetic Hospital','normal','+923000000000')$$,
 'P0001',null,'cancelled requests still count toward daily limit');
select * from finish();
rollback;
