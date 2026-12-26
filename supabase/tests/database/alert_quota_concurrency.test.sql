-- Local disposable Supabase only: separate sessions need committed fixtures.
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(4);

insert into auth.users(id, email, email_confirmed_at, aud, role)
select ('00000000-0000-4000-a157-' || lpad(i::text, 12, '0'))::uuid,
  'quota-worker-' || i || '@example.test', now(), 'authenticated', 'authenticated'
from generate_series(1, 3) i;
insert into public.profiles(id, full_name)
select id, 'Synthetic Quota Worker' from auth.users where id::text like '00000000-0000-4000-a157-%';
insert into public.donors(profile_id, blood_group, city_id)
select '00000000-0000-4000-a157-000000000001', 'AB-', id from public.cities where name = 'Karachi';
insert into public.blood_requests(id, requester_id, blood_group, city_id, hospital_name, urgency, contact_phone)
select ('00000000-0000-4000-b157-' || lpad(i::text, 12, '0'))::uuid,
  ('00000000-0000-4000-a157-' || lpad((2 + i / 3)::text, 12, '0'))::uuid,
  'AB-', c.id, 'Synthetic Quota Hospital', 'normal', '+923000000000'
from generate_series(1, 4) i cross join public.cities c where c.name = 'Karachi';
insert into blood_mail_private.alerts(id, request_id, recipient_id, kind, event_key, status, reserved_at, accepted_at)
select ('00000000-0000-4000-c157-' || lpad(i::text, 12, '0'))::uuid,
  ('00000000-0000-4000-b157-' || lpad(i::text, 12, '0'))::uuid,
  '00000000-0000-4000-a157-000000000001', 'new_request',
  ('00000000-0000-4000-b157-' || lpad(i::text, 12, '0'))::uuid,
  case when i <= 2 then 'accepted' else 'queued' end,
  case when i <= 2 then now() else null end,
  case when i <= 2 then now() else null end
from generate_series(1, 4) i;

-- Generate a disposable credential inside the test database; never print it.
create temporary table quota_test_credential as select gen_random_uuid()::text as password;
do $$
declare test_password text;
begin
  select password into test_password from quota_test_credential;
  execute format('create role quota_test_worker login password %L', test_password);
  grant usage on schema public to quota_test_worker;
  grant execute on function public.claim_blood_email(uuid) to quota_test_worker;
end;
$$;
-- Commit the login before other connections can authenticate with it.
do $$
declare test_password text;
begin
  select password into test_password from quota_test_credential;
  perform extensions.dblink_connect('quota_first',
    'host=' || host(inet_server_addr()) || ' dbname=' || current_database() || ' user=quota_test_worker password=' || test_password);
  perform extensions.dblink_connect('quota_second',
    'host=' || host(inet_server_addr()) || ' dbname=' || current_database() || ' user=quota_test_worker password=' || test_password);
end;
$$;
drop table quota_test_credential;
select extensions.dblink_exec('quota_first', 'begin');
select ok(result is not null, 'first worker reserves the final available slot')
from extensions.dblink('quota_first',
  $$select public.claim_blood_email('00000000-0000-4000-c157-000000000003')$$) as t(result jsonb);
select extensions.dblink_send_query('quota_second',
  $$select public.claim_blood_email('00000000-0000-4000-c157-000000000004')$$);
select pg_sleep(0.2);
select is(extensions.dblink_is_busy('quota_second'), 1, 'competing worker waits for the donor quota lock');
select extensions.dblink_exec('quota_first', 'commit');
select is(result, null::jsonb, 'competing worker sees the committed reservation and cannot exceed cap')
from extensions.dblink_get_result('quota_second') as t(result jsonb);
select is((select reason from blood_mail_private.alerts
  where id = '00000000-0000-4000-c157-000000000004'), 'quota', 'concurrent skip records quota reason');
select extensions.dblink_disconnect('quota_first');
select extensions.dblink_disconnect('quota_second');
revoke execute on function public.claim_blood_email(uuid) from quota_test_worker;
revoke usage on schema public from quota_test_worker;
drop role quota_test_worker;
delete from auth.users where id::text like '00000000-0000-4000-a157-%';
select * from finish();
