begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select set_config('test.city', (select id::text from public.cities where name = 'Karachi'), true);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a050-000000000001', 'comp-donor@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a050-000000000002', 'comp-owner@example.test', now(), 'authenticated', 'authenticated');

insert into public.profiles (id, full_name) values
 ('00000000-0000-4000-a050-000000000001', 'Synthetic Donor'),
 ('00000000-0000-4000-a050-000000000002', 'Synthetic Requester');

insert into public.donors (profile_id, blood_group, city_id) values
 ('00000000-0000-4000-a050-000000000001', 'O+', current_setting('test.city')::smallint);

insert into public.blood_requests (id, requester_id, blood_group, blood_component, city_id, hospital_name, urgency, contact_phone) values
 ('00000000-0000-4000-b050-000000000001', '00000000-0000-4000-a050-000000000002', 'O+', 'platelets',
  current_setting('test.city')::smallint, 'Synthetic Hospital', 'high', '+923000000000');

insert into public.blood_requests (id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone) values
 ('00000000-0000-4000-b050-000000000002', '00000000-0000-4000-a050-000000000002', 'O+',
  current_setting('test.city')::smallint, 'Default Component Hospital', 'normal', '+923000000000');

select is((select blood_component::text from public.blood_requests where id = '00000000-0000-4000-b050-000000000002'),
  'not_sure', 'blood_component defaults to not_sure');

-- Matching remains by blood_group + city_id regardless of blood_component.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a050-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.get_active_requests_for_me()), 2::bigint, 'all matching requests returned regardless of component');
select is((select blood_component::text from public.get_active_requests_for_me() where id = '00000000-0000-4000-b050-000000000001'),
  'platelets', 'get_active_requests_for_me returns blood_component');
reset role;

select * from finish();
rollback;
