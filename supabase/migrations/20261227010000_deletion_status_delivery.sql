-- Preserve only generic status deliveries when their request/response disappears (#56).
alter table blood_mail_private.alerts add column deletion_notice boolean not null default false;
alter table blood_mail_private.alerts alter column request_id drop not null;
alter table blood_mail_private.alerts drop constraint alerts_request_id_fkey;
alter table blood_mail_private.alerts add constraint alerts_request_id_fkey
  foreign key (request_id) references public.blood_requests(id) on delete set null;
alter table blood_mail_private.alerts drop constraint alerts_response_id_fkey;
alter table blood_mail_private.alerts add constraint alerts_response_id_fkey
  foreign key (response_id) references public.request_responses(id) on delete set null;
alter table blood_mail_private.alerts add constraint deletion_notice_kind
  check (not deletion_notice or kind in ('cancelled','expired','withdrawn'));

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare account_id uuid := (select auth.uid());
begin
  if account_id is null or not exists(select 1 from auth.users where id=account_id) then
    raise exception 'Sign in to delete your account.' using errcode='42501';
  end if;
  perform 1 from auth.users where id=account_id for update;
  -- Old undelivered withdrawals are superseded by the deletion transition below.
  delete from blood_mail_private.alerts a using public.request_responses x
    where a.response_id=x.id and x.donor_id=account_id and x.status='accepted'
      and a.kind='withdrawn' and a.status in ('queued','failed');
  update public.blood_requests r set status=case
    when least(r.expires_at,coalesce(r.needed_by,r.expires_at))<=now()
    then 'expired'::public.request_status else 'cancelled'::public.request_status end
    where r.requester_id=account_id and r.status='active';
  update public.request_responses x set status='withdrawn' from public.blood_requests r
    where x.request_id=r.id and x.donor_id=account_id and x.status='accepted' and r.requester_id<>account_id;
  update blood_mail_private.alerts a set deletion_notice=true
    where a.status='queued' and (
      (a.kind in ('cancelled','expired') and exists(select 1 from public.blood_requests r
        where r.id=a.request_id and r.requester_id=account_id))
      or (a.kind='withdrawn' and exists(select 1 from public.request_responses x
        where x.id=a.response_id and x.donor_id=account_id)));
  delete from auth.users where id=account_id;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Keep the established live-request policy intact behind the public worker RPC.
alter function public.claim_blood_email(uuid) set schema blood_mail_private;
revoke all on function blood_mail_private.claim_blood_email(uuid) from public, anon, authenticated, service_role;
create function public.claim_blood_email(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a blood_mail_private.alerts%rowtype; d public.donors%rowtype;
  address text; token uuid:=gen_random_uuid(); unsub uuid;
begin
  select * into a from blood_mail_private.alerts where id=p_id for update;
  if not found then return null; end if;
  if not a.deletion_notice then return blood_mail_private.claim_blood_email(p_id); end if;
  if a.status='leased' and a.lease_until<=now() then
    update blood_mail_private.alerts set status='failed',reason='delivery_unknown',retryable=false,
      lease_token=null,lease_until=null where id=p_id;
    return null;
  end if;
  if not(a.status='queued' or (a.status='failed' and a.retryable and a.attempts<2)) then return null; end if;
  select * into d from public.donors where profile_id=a.recipient_id;
  select email into address from auth.users where id=a.recipient_id and email_confirmed_at is not null;
  if address is null or d.profile_id is null or not d.notify_email then
    update blood_mail_private.alerts set status='skipped',reason='preference',retryable=false where id=p_id;
    return null;
  end if;
  if blood_mail_private.is_in_quiet_hours(d.quiet_hours_enabled,d.quiet_hours_start,d.quiet_hours_end,now()) then
    update blood_mail_private.alerts set status='skipped',reason='quiet_hours',retryable=false where id=p_id;
    return null;
  end if;
  insert into blood_mail_private.unsubscribe_tokens(recipient_id) values(a.recipient_id) on conflict do nothing;
  select t.token into unsub from blood_mail_private.unsubscribe_tokens t where recipient_id=a.recipient_id;
  update blood_mail_private.alerts set status='leased',attempts=attempts+1,retryable=false,reason=null,
    lease_token=token,lease_until=now()+interval '2 minutes',reserved_at=now() where id=p_id;
  return jsonb_build_object('token',token,'address',address,'unsubscribeToken',unsub,
    'event',jsonb_build_object('type',a.kind,'deleted',true));
end;
$$;
revoke all on function public.claim_blood_email(uuid) from public, anon, authenticated;
grant execute on function public.claim_blood_email(uuid) to service_role;

alter function public.claim_blood_push(uuid) set schema blood_push_private;
revoke all on function blood_push_private.claim_blood_push(uuid) from public, anon, authenticated, service_role;
create function public.claim_blood_push(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j blood_push_private.jobs%rowtype; a blood_mail_private.alerts%rowtype;
  s blood_push_private.subscriptions%rowtype; token uuid:=gen_random_uuid();
begin
  select * into j from blood_push_private.jobs where id=p_id for update;
  if not found then return null; end if;
  select * into a from blood_mail_private.alerts where id=j.alert_id;
  if not coalesce(a.deletion_notice,false) then return blood_push_private.claim_blood_push(p_id); end if;
  if j.status='leased' and j.lease_until<=now() then
    update blood_push_private.jobs set status='failed',lease_token=null,lease_until=null where id=p_id;
    return null;
  end if;
  if j.status<>'queued' then return null; end if;
  select * into s from blood_push_private.subscriptions where id=j.subscription_id and owner_id=a.recipient_id;
  if not found then return null; end if;
  update blood_push_private.jobs set status='leased',lease_token=token,lease_until=now()+interval '2 minutes' where id=p_id;
  return jsonb_build_object('token',token,'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth),
    'eventId',a.id,'kind',a.kind);
end;
$$;
revoke all on function public.claim_blood_push(uuid) from public, anon, authenticated;
grant execute on function public.claim_blood_push(uuid) to service_role;
