-- Wake the private email worker after queue inserts. Cron recovers missed wakeups.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
-- Sign wakeups instead of putting the reusable worker token in pg_net's queue.
create function blood_mail_private.sign_email_wakeup(p_token text, p_time text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.hmac(convert_to('blood-email-v1:' || p_time, 'UTF8'),
    decode(p_token, 'hex'), 'sha256'), 'hex');
$$;

create function blood_mail_private.wake_email_worker()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  project_ref text;
  gateway_jwt text;
  worker_token text;
  signed_at text;
  enabled text;
begin
  select decrypted_secret into enabled from vault.decrypted_secrets where name = 'blood_email_enabled';
  if enabled is distinct from 'true' then return false; end if;
  select decrypted_secret into project_ref from vault.decrypted_secrets where name = 'blood_email_project_ref';
  select decrypted_secret into gateway_jwt from vault.decrypted_secrets where name = 'blood_email_gateway_jwt';
  select decrypted_secret into worker_token from vault.decrypted_secrets where name = 'blood_email_worker_token';
  if project_ref is null or project_ref !~ '^[a-z0-9]{20}$' or nullif(gateway_jwt, '') is null
    or worker_token is null or worker_token !~ '^[a-f0-9]{64}$' then return false; end if;

  signed_at := floor(extract(epoch from now()))::bigint::text;
  perform net.http_post(
    url := 'https://' || project_ref || '.supabase.co/functions/v1/send-blood-email',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || gateway_jwt, 'x-blood-worker-time', signed_at,
      'x-blood-worker-signature', blood_mail_private.sign_email_wakeup(worker_token, signed_at)),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
  return true;
end;
$$;

create function blood_mail_private.on_email_queued()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform blood_mail_private.wake_email_worker();
  return new;
exception when others then
  -- Email infrastructure must never undo a request or response.
  return new;
end;
$$;
create trigger wake_email_after_insert after insert on blood_mail_private.alerts
  for each row execute function blood_mail_private.on_email_queued();

revoke all on function blood_mail_private.wake_email_worker(), blood_mail_private.on_email_queued(),
  blood_mail_private.sign_email_wakeup(text, text)
  from public, anon, authenticated, service_role;
select cron.schedule('blood-email-backup', '* * * * *', 'select blood_mail_private.wake_email_worker()');
