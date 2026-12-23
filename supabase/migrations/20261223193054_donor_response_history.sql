-- #37: donor response history with a non-identifying "Request removed" fallback.
--
-- If a request is deleted (admin deletion, requester account deletion or future cleanup),
-- the donor's own response row remains with request_id cleared. No hospital, city, group,
-- notes, patient reference, contact or snapshot is stored in request_responses, and the
-- deleted request row is gone. The donor can still see that they responded, when, and what
-- their own response status was. Deleting a donor account still cascades to their responses.

alter table public.request_responses
  alter column request_id drop not null;

alter table public.request_responses
  drop constraint request_responses_request_id_fkey,
  add constraint request_responses_request_id_fkey
    foreign key (request_id) references public.blood_requests (id) on delete set null;

comment on column public.request_responses.request_id is
  'Null when the request was removed; only the donor''s own response row remains (#37).';

-- Allow only the foreign-key removal (request_id -> null) through the response guard.
-- Nothing else on the row may change except updated_at (set by its own trigger).
-- Browser roles cannot update request_id directly anyway (UPDATE is granted on status only).
create or replace function public.validate_donor_response()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and old.request_id is not null
     and new.request_id is null
     and new.id = old.id
     and new.donor_id = old.donor_id
     and new.status = old.status
     and new.created_at = old.created_at then
    return new;
  end if;

  perform 1 from public.blood_requests where id = new.request_id for update;
  if new.donor_id <> (select auth.uid())
     or new.status not in ('accepted', 'withdrawn')
     or (tg_op = 'INSERT' and new.status <> 'accepted')
     or (new.status = 'accepted' and not public.can_respond_to_request(new.request_id)) then
    raise exception 'This request is no longer available for you to accept.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_donor_response() from public, anon, authenticated;

-- Only the signed-in donor's own rows are returned. Contacts, notes, patient reference,
-- requester identity and request snapshots are never part of this contract.
create function public.get_my_response_history()
returns table (
  response_id uuid,
  request_id uuid,
  responded_at timestamptz,
  response_status public.response_status,
  request_status text,
  hospital_name text,
  city text,
  blood_group public.blood_group
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    resp.id as response_id,
    resp.request_id,
    resp.created_at as responded_at,
    resp.status as response_status,
    case
      when r.id is null then 'removed'
      when r.status = 'active'
        and (r.expires_at <= now() or (r.needed_by is not null and r.needed_by <= now()))
        then 'expired'
      else r.status::text
    end as request_status,
    r.hospital_name,
    c.name as city,
    r.blood_group
  from public.request_responses resp
  left join public.blood_requests r on r.id = resp.request_id
  left join public.cities c on c.id = r.city_id
  where resp.donor_id = (select auth.uid())
  order by resp.created_at desc, resp.id;
$$;

comment on function public.get_my_response_history() is
  'Signed-in donor own response/request summary; no contacts, notes, private references or requester identity (#37).';

revoke all on function public.get_my_response_history() from public, anon;
grant execute on function public.get_my_response_history() to authenticated;
