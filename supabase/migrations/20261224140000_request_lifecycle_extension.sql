alter table public.blood_requests add column extension_used boolean not null default false;
-- Deadline changes must go through the checked, single-use operation.
revoke update (needed_by) on public.blood_requests from authenticated;

create function public.extend_my_blood_request(p_request_id uuid, p_hours integer)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  r public.blood_requests%rowtype;
  deadline timestamptz;
  next_deadline timestamptz;
begin
  if p_hours is null or p_hours < 1 or p_hours > 24 then
    raise exception using errcode = '23514', message = 'Choose 1 to 24 hours.';
  end if;
  select * into r from public.blood_requests where id = p_request_id for update;
  if not found or (select auth.uid()) is null or r.requester_id <> (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Only the owner can extend this request.';
  end if;
  deadline := least(r.expires_at, coalesce(r.needed_by, r.expires_at));
  if r.status <> 'active' or deadline <= now() or r.extension_used then
    raise exception using errcode = '42501', message = 'This request cannot be extended.';
  end if;
  next_deadline := deadline + make_interval(hours => p_hours);
  update public.blood_requests set expires_at = next_deadline,
    needed_by = case when r.needed_by is null then null else next_deadline end,
    extension_used = true where id = r.id;
  return next_deadline;
end;
$$;
revoke all on function public.extend_my_blood_request(uuid, integer) from public, anon;
grant execute on function public.extend_my_blood_request(uuid, integer) to authenticated;

create function public.validate_request_final_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = new.status then return new; end if;
  if old.status <> 'active' then
    raise exception using errcode = '23514', message = 'A finished request cannot change status.';
  end if;
  if least(old.expires_at, coalesce(old.needed_by, old.expires_at)) <= now() then
    if new.status <> 'expired' then
      raise exception using errcode = '23514', message = 'This request has expired.';
    end if;
  elsif new.status not in ('fulfilled', 'cancelled') then
    raise exception using errcode = '23514', message = 'This status change is not allowed.';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_request_final_status() from public, anon, authenticated;
create trigger validate_request_final_status before update of status on public.blood_requests
  for each row execute function public.validate_request_final_status();

-- Reads already enforce the deadline immediately; this records the final state and event.
create function blood_private.expire_blood_requests()
returns void language sql security definer set search_path = '' as $$
  update public.blood_requests set status = 'expired'
  where status = 'active' and least(expires_at, coalesce(needed_by, expires_at)) <= now();
$$;
revoke all on function blood_private.expire_blood_requests() from public, anon, authenticated, service_role;
select cron.schedule('blood-request-expiry', '* * * * *', 'select blood_private.expire_blood_requests()');
