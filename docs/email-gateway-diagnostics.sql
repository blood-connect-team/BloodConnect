-- Read-only operational checks. Never select decrypted Vault values or HTTP headers.
select jsonb_build_object(
  'gateway_configured', exists(select 1 from vault.secrets where name='blood_email_gateway_jwt'),
  'jobs', (select jsonb_agg(jsonb_build_object('name',jobname,'active',active))
    from cron.job where jobname in ('blood-email-backup','blood-donor-dispatch')),
  'http', (select jsonb_agg(t) from (
    select status_code, error_msg, count(*) as total from net._http_response
    where created > now()-interval '15 minutes' group by status_code,error_msg
  ) t)
) as scheduler_status;
