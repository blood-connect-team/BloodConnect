begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a030-000000000001','deleting@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a030-000000000002','survivor@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a030-000000000003','requester@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name,phone) values
 ('00000000-0000-4000-a030-000000000001','Deleting User','+923000000001'),
 ('00000000-0000-4000-a030-000000000002','Surviving Donor','+923000000002'),
 ('00000000-0000-4000-a030-000000000003','Other Requester','+923000000003');
insert into public.donors(profile_id,blood_group,city_id)
 select p.id,'O+',c.id from public.profiles p cross join public.cities c
 where p.id in ('00000000-0000-4000-a030-000000000001','00000000-0000-4000-a030-000000000002')
   and c.name='Karachi';
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone,notes,patient_reference)
 select '00000000-0000-4000-b030-000000000001','00000000-0000-4000-a030-000000000001',
   'O+',id,'Synthetic Hospital','normal','+923000000001','Synthetic note','Private reference'
 from public.cities where name='Karachi';
insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
 select '00000000-0000-4000-b030-000000000002','00000000-0000-4000-a030-000000000003',
   'O+',id,'Other Hospital','normal','+923000000003'
 from public.cities where name='Karachi';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a030-000000000002","role":"authenticated"}',true);
set local role authenticated;
insert into public.request_responses(request_id,donor_id) values
 ('00000000-0000-4000-b030-000000000001',auth.uid());
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a030-000000000001","role":"authenticated"}',true);
set local role authenticated;
insert into public.request_responses(request_id,donor_id) values
 ('00000000-0000-4000-b030-000000000002',auth.uid());
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a030-000000000001","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$delete from public.profiles where id=auth.uid()$$,
 '42501',null,'direct profile deletion is denied');
select lives_ok($$select public.delete_my_account()$$,'owner can delete the account');
reset role;

select is((select count(*) from auth.users where id='00000000-0000-4000-a030-000000000001'),0::bigint,'auth user removed');
select is((select count(*) from public.profiles where id='00000000-0000-4000-a030-000000000001'),0::bigint,'profile removed');
select is((select count(*) from public.blood_requests where id='00000000-0000-4000-b030-000000000001'),0::bigint,'owned request and private fields removed');
select is((select count(*) from public.request_responses where donor_id='00000000-0000-4000-a030-000000000001'),0::bigint,'donor response removed');
select is((select count(*) from public.notifications where recipient_id='00000000-0000-4000-a030-000000000002'
  and kind='cancelled' and request_id is null),1::bigint,'affected donor keeps generic cancellation notice');
select is((select count(*) from public.notifications where recipient_id='00000000-0000-4000-a030-000000000003'
  and kind='withdrawn'),1::bigint,'other requester keeps generic withdrawal notice');
select is((select count(*) from auth.users where id='00000000-0000-4000-a030-000000000003'),1::bigint,'other user remains');

insert into public.blood_requests(id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone,notes,patient_reference)
 select '00000000-0000-4000-b030-000000000003','00000000-0000-4000-a030-000000000003',
   'O+',id,'Finished Hospital','normal','+923000000003','Old directions','Private note'
 from public.cities where name='Karachi';
update public.blood_requests set status='fulfilled' where id='00000000-0000-4000-b030-000000000003';
update public.blood_requests set finished_at=now()-interval '31 days'
  where id='00000000-0000-4000-b030-000000000003';
select is(blood_private.erase_finished_request_details(),1,'one old finished request scrubbed');
select is((select contact_phone::text from public.blood_requests where id='00000000-0000-4000-b030-000000000003'),null::text,'old contact erased');
select is((select notes from public.blood_requests where id='00000000-0000-4000-b030-000000000003'),null::text,'old notes erased');
select is((select patient_reference from public.blood_requests where id='00000000-0000-4000-b030-000000000003'),null::text,'old private reference erased');
select is((select count(*) from public.profiles where id='00000000-0000-4000-a030-000000000003'),1::bigint,'cleanup leaves active profile intact');
select is((select count(*) from public.blood_requests where id='00000000-0000-4000-b030-000000000002' and contact_phone is not null),1::bigint,'active request contact untouched');
select * from finish();
rollback;
