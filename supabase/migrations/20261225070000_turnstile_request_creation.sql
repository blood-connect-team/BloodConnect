-- Request inserts must pass through create-blood-request so Turnstile is verified first.
revoke insert on public.blood_requests from authenticated;
grant select, insert on public.blood_requests to service_role;
drop policy if exists "Requests: create own, active" on public.blood_requests;
