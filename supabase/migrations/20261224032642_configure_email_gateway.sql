-- Service-only setup for the public project JWT used by the scheduler.
create function public.configure_blood_email_gateway(p_jwt text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb;
  payload text;
  secret_id uuid;
begin
  if p_jwt is null or p_jwt !~ '^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' then
    raise exception 'Expected a public anon JWT.' using errcode = '22023';
  end if;
  payload := translate(split_part(p_jwt, '.', 2), '-_', '+/');
  claims := convert_from(decode(rpad(payload, ((length(payload) + 3) / 4) * 4, '='), 'base64'), 'UTF8')::jsonb;
  if claims->>'role' is distinct from 'anon' or claims->>'ref' is distinct from 'rxofiaejsqchywueziwr' then
    raise exception 'Expected the staging public anon JWT.' using errcode = '22023';
  end if;
  select id into secret_id from vault.secrets where name = 'blood_email_gateway_jwt';
  if secret_id is null then
    perform vault.create_secret(p_jwt, 'blood_email_gateway_jwt', 'Public staging gateway JWT for email scheduling');
  else
    perform vault.update_secret(secret_id, p_jwt);
  end if;
  return true;
end;
$$;
revoke all on function public.configure_blood_email_gateway(text) from public, anon, authenticated;
grant execute on function public.configure_blood_email_gateway(text) to service_role;
