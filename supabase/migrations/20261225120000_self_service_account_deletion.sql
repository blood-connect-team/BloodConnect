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

-- Final requests keep non-identifying history while sensitive request fields
-- are cleared 30 days after the status first becomes final.
alter table public.blood_requests add column finished_at timestamptz;
update public.blood_requests set finished_at = updated_at where status <> 'active';
alter table public.blood_requests alter column contact_phone drop not null;
alter table public.blood_requests add constraint active_request_has_contact
  check (status <> 'active' or contact_phone is not null);

create function blood_private.record_request_finished_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'active' and new.status <> 'active' then
    new.finished_at := now();
  end if;
  return new;
end;
$$;
revoke all on function blood_private.record_request_finished_at() from public, anon, authenticated, service_role;
create trigger record_request_finished_at before update of status on public.blood_requests
  for each row execute function blood_private.record_request_finished_at();

create function blood_private.erase_finished_request_details()
returns integer language plpgsql security definer set search_path = '' as $$
declare erased integer;
begin
  update public.blood_requests
    set contact_phone = null, patient_reference = null, notes = null
    where status <> 'active' and finished_at <= now() - interval '30 days'
      and (contact_phone is not null or patient_reference is not null or notes is not null);
  get diagnostics erased = row_count;
  return erased;
end;
$$;
revoke all on function blood_private.erase_finished_request_details() from public, anon, authenticated, service_role;
select cron.schedule('blood-request-sensitive-field-cleanup', '0 3 * * *',
  'select blood_private.erase_finished_request_details()');
