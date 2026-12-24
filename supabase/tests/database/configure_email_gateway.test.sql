begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(not has_function_privilege('authenticated', 'public.configure_blood_email_gateway(text)', 'EXECUTE'),
  'users cannot configure the gateway');
select ok(not has_function_privilege('anon', 'public.configure_blood_email_gateway(text)', 'EXECUTE'),
  'anonymous callers cannot configure the gateway');
select ok(has_function_privilege('service_role', 'public.configure_blood_email_gateway(text)', 'EXECUTE'),
  'service role can configure the gateway');
select throws_ok($$select public.configure_blood_email_gateway('invalid')$$, '22023', null, 'invalid keys rejected');
select throws_ok($$select public.configure_blood_email_gateway('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abc')$$,
  '22023', null, 'service role keys rejected');
select * from finish();
rollback;
