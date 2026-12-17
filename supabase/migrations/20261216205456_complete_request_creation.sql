-- #25: explicit request fields, verified requesters and owner-only private detail reads.
alter type public.urgency_level rename value 'medium' to 'normal';
alter table public.blood_requests alter column urgency drop default;
alter table public.blood_requests
  add column hospital_address text check (char_length(hospital_address) <= 250),
  add column hospital_latitude double precision check (hospital_latitude between -90 and 90),
  add column hospital_longitude double precision check (hospital_longitude between -180 and 180),
  add column hospital_pin_confirmed boolean not null default false,
  add constraint hospital_pin_complete check (
    (hospital_latitude is null and hospital_longitude is null and not hospital_pin_confirmed)
    or (hospital_latitude is not null and hospital_longitude is not null and hospital_pin_confirmed)
  );

create function public.is_email_verified()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.users u
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null);
$$;
revoke all on function public.is_email_verified() from public, anon;
grant execute on function public.is_email_verified() to authenticated;

alter policy "Requests: create own, active" on public.blood_requests
  with check (requester_id = (select auth.uid()) and status = 'active' and (select public.is_email_verified()));
-- Admin moderation must use a separate minimal contract (#33), not private owner fields.
alter policy "Requests: read own, admins read all" on public.blood_requests
  using (requester_id = (select auth.uid()));
alter policy "Requests: read own, admins read all" on public.blood_requests
  rename to "Requests: read own private details";

create function public.validate_request_creation()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.urgency is null then
    raise exception using errcode = '23514', message = 'Choose Critical, High or Normal.';
  end if;
  new.hospital_name := btrim(new.hospital_name);
  new.hospital_address := nullif(btrim(new.hospital_address), '');
  if char_length(new.patient_reference) > 60 then
    raise exception using errcode = '23514', message = 'Keep the private reference under 60 characters.';
  end if;
  if new.needed_by is not null and new.needed_by <= now() then
    raise exception using errcode = '23514', message = 'Choose a future needed-by time.';
  end if;
  new.expires_at := least(now() + interval '48 hours', coalesce(new.needed_by, now() + interval '48 hours'));
  return new;
end;
$$;
revoke all on function public.validate_request_creation() from public, anon, authenticated;
create trigger requests_creation_contract before insert on public.blood_requests
  for each row execute function public.validate_request_creation();
