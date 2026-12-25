begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-4000-a032-000000000001', 'turnstile-owner@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, full_name)
  values ('00000000-0000-4000-a032-000000000001', 'Synthetic Requester');

select ok(not has_table_privilege('authenticated', 'public.blood_requests', 'insert'),
  'authenticated clients cannot insert requests without server-side challenge verification');
select ok(has_table_privilege('service_role', 'public.blood_requests', 'insert'),
  'the verified edge function can insert requests through its private service credential');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a032-000000000001","role":"authenticated"}', true);
select throws_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency)
  values (auth.uid(), 'O+', (select id from public.cities where name = 'Karachi'), 'Synthetic Hospital', '+923000000000', 'high')$$,
  '42501', null, 'direct PostgREST insert is denied');
reset role;

set local role service_role;
select lives_ok($$insert into public.blood_requests (requester_id, blood_group, city_id, hospital_name, contact_phone, urgency)
  values ('00000000-0000-4000-a032-000000000001', 'O+', (select id from public.cities where name='Karachi'),
    'Synthetic Service Hospital', '+923000000000', 'normal')$$,
  'verified service inserts successfully through all request triggers');
reset role;

select * from finish();
rollback;
