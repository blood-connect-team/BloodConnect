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
 where p.id in ('00000000-0000-4000-a030-000000000001','00000000-0000-4000-a030-000000000002','00000000-0000-4000-a030-000000000003')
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

insert into blood_push_private.subscriptions(owner_id,endpoint,p256dh,auth) values
 ('00000000-0000-4000-a030-000000000002','https://fcm.googleapis.com/fcm/send/synthetic-deletion56',repeat('A',87),repeat('A',22));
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

select set_config('test.cancel', (select id::text from blood_mail_private.alerts
  where recipient_id='00000000-0000-4000-a030-000000000002' and kind='cancelled'),true);
select set_config('test.withdraw', (select id::text from blood_mail_private.alerts
  where recipient_id='00000000-0000-4000-a030-000000000003' and kind='withdrawn'),true);
select is((select request_id from blood_mail_private.alerts where id=current_setting('test.cancel')::uuid),null::uuid,
  'surviving cancellation has no deleted request reference');
select is((select response_id from blood_mail_private.alerts where id=current_setting('test.withdraw')::uuid),null::uuid,
  'surviving withdrawal has no deleted response reference');
update public.donors set available=false where profile_id='00000000-0000-4000-a030-000000000002';
set local role service_role;
select set_config('test.cancel_claim',public.claim_blood_email(current_setting('test.cancel')::uuid)::text,true);
select is(current_setting('test.cancel_claim')::jsonb->'event','{"type":"cancelled","deleted":true}'::jsonb,
  'cancelled account email contains only generic status, even with donor unavailable');
select is(public.claim_blood_email(current_setting('test.cancel')::uuid),null::jsonb,'duplicate cancellation claim blocked');
select ok(public.finish_blood_email(current_setting('test.cancel')::uuid,
  (current_setting('test.cancel_claim')::jsonb->>'token')::uuid,'accepted','provider_accepted',false),
  'cancellation provider acceptance recorded');
reset role;
select set_config('test.push',(select id::text from blood_push_private.jobs where alert_id=current_setting('test.cancel')::uuid),true);
set local role service_role;
select set_config('test.push_claim',public.claim_blood_push(current_setting('test.push')::uuid)::text,true);
select is(current_setting('test.push_claim')::jsonb->>'kind','cancelled','deletion push remains deliverable');
select is(public.claim_blood_push(current_setting('test.push')::uuid),null::jsonb,'duplicate deletion push claim blocked');
select ok(public.finish_blood_push(current_setting('test.push')::uuid,
  (current_setting('test.push_claim')::jsonb->>'token')::uuid,true,false),'deletion push outcome recorded');
reset role;
update public.donors set notify_email=false where profile_id='00000000-0000-4000-a030-000000000003';
set local role service_role;
select is(public.claim_blood_email(current_setting('test.withdraw')::uuid),null::jsonb,'deletion withdrawal respects opt-out');
reset role;
select is((select reason from blood_mail_private.alerts where id=current_setting('test.withdraw')::uuid),
  'preference','deletion withdrawal opt-out recorded accurately');
select ok(not has_function_privilege('authenticated','public.claim_blood_email(uuid)','execute'),
  'users cannot invoke worker email claims');
select ok(not has_function_privilege('anon','public.claim_blood_push(uuid)','execute'),
  'anonymous users cannot invoke push claims');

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
