-- Delete the signed-in account in one database transaction (#30).
-- Direct profile/donor deletion bypasses cancellation and notification events.
revoke delete on public.profiles, public.donors from authenticated;

-- Keep the action record if an admin deletes their account, without retaining
-- a reference to that person's profile.
alter table public.admin_audit_logs drop constraint admin_audit_logs_admin_id_fkey;
alter table public.admin_audit_logs alter column admin_id drop not null;
alter table public.admin_audit_logs add constraint admin_audit_logs_admin_id_fkey
  foreign key (admin_id) references public.profiles(id) on delete set null;

create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare account_id uuid := (select auth.uid());
begin
  if account_id is null or not exists (select 1 from auth.users where id = account_id) then
    raise exception 'Sign in to delete your account.' using errcode = '42501';
  end if;

  -- Serialize deletion with other account changes. The auth row disappears last;
  -- any failure rolls back every status change and notification.
  perform 1 from auth.users where id = account_id for update;

  update public.blood_requests r
    set status = case when least(r.expires_at, coalesce(r.needed_by, r.expires_at)) <= now()
      then 'expired'::public.request_status else 'cancelled'::public.request_status end
    where r.requester_id = account_id and r.status = 'active';

  update public.request_responses x set status = 'withdrawn'
    from public.blood_requests r
    where x.request_id = r.id and x.donor_id = account_id
      and x.status = 'accepted' and r.requester_id <> account_id;

  -- Cascades remove the profile, donor, private request data, reports, device
  -- subscriptions and queued delivery records. Surviving users keep only
  -- generic in-app status events, with request_id cleared for deleted requests.
  delete from auth.users where id = account_id;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
