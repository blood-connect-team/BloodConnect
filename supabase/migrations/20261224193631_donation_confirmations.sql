-- #55: requester-confirmed donations. Separate from acceptance counts, self-reported
-- last donation date and medical eligibility. The audit rows live in a private schema
-- with RLS and no browser grants; deleting the request or response removes them too.
create table blood_private.donation_confirmations (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.blood_requests (id) on delete cascade,
  response_id   uuid not null unique references public.request_responses (id) on delete cascade,
  donor_id      uuid not null references public.donors (profile_id) on delete cascade,
  outcome       text not null check (outcome in ('donated', 'did_not_come')),
  confirmed_by  uuid not null references public.profiles (id) on delete cascade,
  confirmed_at  timestamptz not null default now()
);
create index donation_confirmations_request_idx
  on blood_private.donation_confirmations (request_id, outcome);
alter table blood_private.donation_confirmations enable row level security;
revoke all on table blood_private.donation_confirmations from public, anon, authenticated, service_role;

-- Only the owner of the request may confirm one of its accepted responses, once.
create function public.confirm_donation(p_response_id uuid, p_outcome text)
returns table (
  response_id uuid,
  outcome text,
  confirmed_by uuid,
  confirmed_at timestamptz,
  donated_count integer,
  units_needed smallint,
  consider_fulfilment boolean
)
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  req public.blood_requests%rowtype;
  resp public.request_responses%rowtype;
  confirmed timestamptz;
  donated integer;
begin
  if caller is null or p_outcome not in ('donated', 'did_not_come') then
    raise exception 'Choose Donated or Did not come.' using errcode = '22023';
  end if;
  select r.* into req from public.blood_requests r
    join public.request_responses x on x.request_id = r.id
    where x.id = p_response_id for update of r;
  if not found or req.requester_id <> caller then
    raise exception 'Only the request owner can confirm a donation.' using errcode = '42501';
  end if;
  select * into resp from public.request_responses where id = p_response_id for update;
  if resp.status <> 'accepted' then
    raise exception 'Only an accepted response can be confirmed.' using errcode = '23514';
  end if;
  if exists (select 1 from blood_private.donation_confirmations c where c.response_id = p_response_id) then
    raise exception 'This response has already been confirmed.' using errcode = '23505';
  end if;
  insert into blood_private.donation_confirmations(request_id, response_id, donor_id, outcome, confirmed_by)
  values (resp.request_id, resp.id, resp.donor_id, p_outcome, caller)
  returning blood_private.donation_confirmations.confirmed_at into confirmed;
  select count(*)::integer into donated from blood_private.donation_confirmations c
    where c.request_id = resp.request_id and c.outcome = 'donated';
  return query select resp.id, p_outcome, caller, confirmed, donated, req.units_needed,
    req.status = 'active' and req.expires_at > now()
      and (req.needed_by is null or req.needed_by > now())
      and donated >= req.units_needed;
end;
$$;
revoke all on function public.confirm_donation(uuid, text) from public, anon;
grant execute on function public.confirm_donation(uuid, text) to authenticated;

-- The donor sees only their own confirmation outcomes (no requester or request identity).
create function public.get_my_donation_confirmations()
returns table (response_id uuid, outcome text, confirmed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.response_id, c.outcome, c.confirmed_at
  from blood_private.donation_confirmations c
  where c.donor_id = (select auth.uid())
  order by c.confirmed_at desc, c.response_id;
$$;
revoke all on function public.get_my_donation_confirmations() from public, anon;
grant execute on function public.get_my_donation_confirmations() to authenticated;

-- The owner sees confirmation status for accepted responses on their active request.
-- Donor names are already available through get_request_contacts(); no new contact data.
create function public.get_my_request_donation_status(p_request_id uuid)
returns table (response_id uuid, full_name text, outcome text, confirmed_by uuid, confirmed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.id, p.full_name, c.outcome, c.confirmed_by, c.confirmed_at
  from public.blood_requests r
  join public.request_responses x on x.request_id = r.id and x.status = 'accepted'
  join public.profiles p on p.id = x.donor_id
  left join blood_private.donation_confirmations c on c.response_id = x.id
  where r.id = p_request_id and r.requester_id = (select auth.uid())
    and r.status = 'active' and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now())
  order by x.created_at desc, x.id;
$$;
revoke all on function public.get_my_request_donation_status(uuid) from public, anon;
grant execute on function public.get_my_request_donation_status(uuid) to authenticated;
