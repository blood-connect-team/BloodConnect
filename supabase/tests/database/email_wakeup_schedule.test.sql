begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(not has_function_privilege('anon', 'blood_mail_private.wake_email_worker()', 'EXECUTE'),
  'anonymous users cannot wake the worker');
select ok(not has_function_privilege('authenticated', 'blood_mail_private.wake_email_worker()', 'EXECUTE'),
  'users cannot wake the worker directly');
select ok(not has_function_privilege('service_role', 'blood_mail_private.wake_email_worker()', 'EXECUTE'),
  'worker cannot read scheduler credentials');
select ok(not has_function_privilege('authenticated', 'blood_mail_private.sign_email_wakeup(text,text)', 'EXECUTE'),
  'users cannot sign worker wakeups');
select is(blood_mail_private.sign_email_wakeup(repeat('11', 32), '1700000000'),
  '8e62190c4be5b93699b713eeb8c604d359b28c21f9966e602d9c95038c772c93',
  'SQL signs wakeups using the expected HMAC');
select ok(exists (select 1 from pg_trigger where tgname = 'wake_email_after_insert' and not tgisinternal),
  'queue inserts wake the worker');
select ok(exists (select 1 from cron.job where jobname = 'blood-email-backup' and schedule = '* * * * *' and active),
  'backup schedule runs every minute');
select * from finish();
rollback;
