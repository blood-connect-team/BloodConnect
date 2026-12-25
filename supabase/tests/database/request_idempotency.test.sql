begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id, email, email_confirmed_at, aud, role)
values ('00000000-0000-4000-a029-000000000001', 'requester-29@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles(id, full_name)
values ('00000000-0000-4000-a029-000000000001', 'Synthetic Requester');
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a029-000000000001","role":"authenticated"}', true);
-- Request creation now reaches the database only through the trusted Edge Function.
set local role service_role;
select lives_ok($$insert into public.blood_requests(requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, idempotency_key)
  values (auth.uid(), 'Synthetic Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000',
  '00000000-0000-4000-b029-000000000001')$$, 'first submission is saved');
select throws_ok($$insert into public.blood_requests(requester_id, hospital_name, city_id, blood_group, urgency, contact_phone, idempotency_key)
  values (auth.uid(), 'Synthetic Hospital', current_setting('test.city')::smallint, 'O+', 'normal', '+923000000000',
  '00000000-0000-4000-b029-000000000001')$$, '23505', null, 'a second tab or retry with the same key cannot insert twice');
select is((select count(*)::int from public.blood_requests where idempotency_key = '00000000-0000-4000-b029-000000000001'),
  1, 'one request remains for the key');
reset role;
select * from finish();
rollback;
