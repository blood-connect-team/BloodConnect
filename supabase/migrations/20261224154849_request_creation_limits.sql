create function public.enforce_request_creation_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare active_count integer; recent_count integer;
begin
  new.created_at := now();
  -- Serialize creations for this account, including simultaneous browser tabs.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.requester_id::text, 32001));
  if new.idempotency_key is not null and exists (
    select 1 from public.blood_requests r where r.requester_id = new.requester_id
      and r.idempotency_key = new.idempotency_key
  ) then return new; end if; -- The unique key handles the retry without consuming another slot.
  select count(*) filter (where status = 'active' and expires_at > now() and (needed_by is null or needed_by > now())),
    count(*) filter (where created_at > now() - interval '24 hours')
    into active_count, recent_count from public.blood_requests where requester_id = new.requester_id;
  if active_count >= 3 then raise exception 'You already have 3 active requests. Finish or cancel one first.'; end if;
  if recent_count >= 5 then raise exception 'You have reached 5 new requests in 24 hours. Please try later.'; end if;
  return new;
end;
$$;
revoke all on function public.enforce_request_creation_limits() from public, anon, authenticated;
create trigger requests_creation_limits before insert on public.blood_requests
  for each row execute function public.enforce_request_creation_limits();
