begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('00000000-0000-4000-a113-' || lpad(n::text,12,'0'))::uuid,
  'demo-' || n || '@example.test', now(), 'authenticated', 'authenticated' from generate_series(1,5) n;
insert into public.profiles (id, full_name, phone)
select id, 'Synthetic Demo ' || right(id::text,1), ('+92300113000' || right(id::text,1))::public.phone_e164
from auth.users where id::text like '00000000-0000-4000-a113-%';
insert into public.donors (profile_id, blood_group, city_id)
select id, case when right(id::text,1)::int <= 3 then 'O+'::public.blood_group else 'B+'::public.blood_group end,
  current_setting('test.city')::smallint
from auth.users where id::text like '00000000-0000-4000-a113-%' and right(id::text,1) <> '1';
insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone, notes, patient_reference)
select ('00000000-0000-4000-b113-' || lpad(n::text,12,'0'))::uuid,
  '00000000-0000-4000-a113-000000000001', case when n = 1 then 'O+'::public.blood_group else 'B+'::public.blood_group end,
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'normal', '+923001130001', 'Use main entrance', 'Owner only'
from generate_series(1,2) n;

-- Four separate authenticated identities: each sees exactly their group's request.
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000002","role":"authenticated"}',true);
set local role authenticated;
select results_eq($$select blood_group::text from public.get_active_requests_for_me()$$, $$values ('O+'::text)$$, 'O donor one sees only O request');
select is((select notes from public.get_active_requests_for_me()), 'Use main entrance', 'matching donor sees allowed notes');
select is_empty($$select * from public.blood_requests$$, 'matching donor cannot read private request table');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000001')$$, 'no contacts before consent');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000002',auth.uid())$$,'42501',null,'direct wrong-group acceptance denied');
select lives_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000001',auth.uid())$$,'matching donor accepts');
select is((select count(*)::int from public.get_request_contacts('00000000-0000-4000-b113-000000000001')),1,'accepted donor sees requester');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000001',auth.uid())$$,'23505',null,'duplicate response denied');
select lives_ok($$update public.donors set available=false where profile_id=auth.uid()$$,'donor can pause after accepting');
select is((select count(*)::int from public.get_active_requests_for_me()),1,'accepted commitment remains visible while paused');
select lives_ok($$update public.request_responses set status='withdrawn' where donor_id=auth.uid()$$,'paused donor can withdraw');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000001')$$,'withdrawal revokes donor contact access');
select is_empty($$select * from public.get_active_requests_for_me()$$,'unavailable withdrawn donor gets no new matches');
select throws_ok($$update public.request_responses set status='accepted' where donor_id=auth.uid()$$,'42501',null,'paused re-acceptance denied');
update public.donors set available=true,available_from=current_date+1 where profile_id=auth.uid();
select throws_ok($$update public.request_responses set status='accepted' where donor_id=auth.uid()$$,'42501',null,'future availability denies acceptance');
update public.donors set available_from=null where profile_id=auth.uid();
select lives_ok($$update public.request_responses set status='accepted' where donor_id=auth.uid()$$,'fresh eligible re-acceptance succeeds');
select is((select count(*)::int from public.request_responses where donor_id=auth.uid()),1,'re-acceptance reuses one row');
select throws_ok($$update public.request_responses set status='donated' where donor_id=auth.uid()$$,'42501',null,'donor cannot assert an unimplemented donated state');
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000003","role":"authenticated"}',true);
set local role authenticated;
select results_eq($$select blood_group::text from public.get_active_requests_for_me()$$,$$values ('O+'::text)$$,'O donor two sees only O request');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000001')$$,'another matching donor cannot see accepted pair contacts');
update public.donors set available=false where profile_id=auth.uid();
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000001',auth.uid())$$,'42501',null,'unavailable donor cannot first accept');
update public.donors set available=true where profile_id=auth.uid();
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000004","role":"authenticated"}',true);
set local role authenticated;
select results_eq($$select blood_group::text from public.get_active_requests_for_me()$$,$$values ('B+'::text)$$,'B donor one sees only B request');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000001',auth.uid())$$,'42501',null,'B donor cannot accept O request');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000005","role":"authenticated"}',true);
set local role authenticated;
select results_eq($$select blood_group::text from public.get_active_requests_for_me()$$,$$values ('B+'::text)$$,'B donor two sees only B request');
select lives_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000002',auth.uid())$$,'B matching acceptance works');
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000001","role":"authenticated"}',true);
set local role authenticated;
select is((select count(*)::int from public.get_request_contacts('00000000-0000-4000-b113-000000000001')),1,'owner sees only O accepted donor');
select is((select phone from public.get_request_contacts('00000000-0000-4000-b113-000000000002')),'+923001130005','owner sees correct B accepted donor');
select lives_ok($$update public.blood_requests set status='cancelled' where id='00000000-0000-4000-b113-000000000001'$$,'owner cancels');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000001')$$,'cancelled owner cannot fetch contacts');
select throws_ok($$update public.blood_requests set status='active' where id='00000000-0000-4000-b113-000000000001'$$,'23514',null,'final request cannot reopen contact access');
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000002","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000001')$$,'cancelled donor cannot fetch contacts');
select throws_ok($$update public.request_responses set status='accepted' where donor_id=auth.uid()$$,'42501',null,'final re-acceptance denied');
reset role;

-- Simulate elapsed effective deadline without waiting; no hosted data is changed.
update public.blood_requests set needed_by=now()-interval '1 minute' where id='00000000-0000-4000-b113-000000000002';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000005","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_active_requests_for_me()$$,'past needed-by excludes an otherwise active accepted request');
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000002')$$,'past needed-by revokes contact access');
select throws_ok($$update public.request_responses set status='accepted' where donor_id=auth.uid()$$,'42501',null,'past deadline denies re-acceptance');
reset role;

-- Reset the simulated deadline in this privileged fixture before testing a valid fulfilment.
update public.blood_requests set needed_by=null where id='00000000-0000-4000-b113-000000000002';
update public.blood_requests set status='fulfilled' where id='00000000-0000-4000-b113-000000000002';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000005","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000002')$$,'fulfilled request revokes donor contacts');
reset role;

-- Own request and city mismatch checks use independent new fixtures.
insert into public.blood_requests (id,requester_id,blood_group,city_id,hospital_name,urgency,contact_phone)
values ('00000000-0000-4000-b113-000000000003','00000000-0000-4000-a113-000000000003','O+',current_setting('test.city')::smallint,'Own synthetic hospital','high','+923001130003');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000003","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000003',auth.uid())$$,'42501',null,'own-request acceptance denied');
reset role;
update public.cities set is_active=true where name='Lahore';
update public.donors set city_id=(select id from public.cities where name='Lahore') where profile_id='00000000-0000-4000-a113-000000000002';
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a113-000000000002","role":"authenticated"}',true);
set local role authenticated;
select is_empty($$select * from public.get_active_requests_for_me()$$,'wrong-city donor sees no new request');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000003',auth.uid())$$,'42501',null,'wrong-city direct acceptance denied');
reset role;
update public.donors set city_id=current_setting('test.city')::smallint where profile_id='00000000-0000-4000-a113-000000000002';
update public.cities set is_active=false where name='Karachi';
set local role authenticated;
select is_empty($$select * from public.get_active_requests_for_me()$$,'inactive city has no new matching requests');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000003',auth.uid())$$,'42501',null,'inactive-city acceptance denied');
reset role;
update public.cities set is_active=true where name='Karachi';
update public.blood_requests set created_at=now()-interval '3 hours',expires_at=now()-interval '1 hour' where id='00000000-0000-4000-b113-000000000003';
set local role authenticated;
select is_empty($$select * from public.get_active_requests_for_me()$$,'elapsed expiry excluded at query time');
select throws_ok($$insert into public.request_responses (request_id,donor_id) values ('00000000-0000-4000-b113-000000000003',auth.uid())$$,'42501',null,'elapsed-expiry acceptance denied');
reset role;
set local role anon;
select throws_ok($$select * from public.get_request_contacts('00000000-0000-4000-b113-000000000002')$$,'42501',null,'anonymous contacts denied');
reset role;
select * from finish();
rollback;
