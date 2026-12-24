alter table public.notifications add column event_key uuid;
create unique index notifications_event_unique on public.notifications(recipient_id, kind, event_key);
alter policy "Notifications: recipient marks own as read" on public.notifications
  using (recipient_id = (select auth.uid()) and channel = 'in_app')
  with check (recipient_id = (select auth.uid()) and channel = 'in_app' and status = 'read');

create function blood_mail_private.inbox_new_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(recipient_id, request_id, channel, kind, status, event_key)
  select d.profile_id, new.id, 'in_app', 'new_request', 'queued', new.id
  from public.donors d join public.cities c on c.id = d.city_id
  where d.profile_id <> new.requester_id and d.city_id = new.city_id and d.blood_group = new.blood_group
    and d.available and (d.available_from is null or d.available_from <= current_date)
    and c.is_active and c.name = 'Karachi' and new.status = 'active' and new.expires_at > now()
    and (new.needed_by is null or new.needed_by > now())
  on conflict (recipient_id, kind, event_key) do nothing;
  return new;
end;
$$;
revoke all on function blood_mail_private.inbox_new_request() from public, anon, authenticated, service_role;
create trigger inbox_new_request after insert on public.blood_requests
  for each row execute function blood_mail_private.inbox_new_request();

create function blood_mail_private.inbox_status_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind in ('accepted','withdrawn','cancelled','fulfilled','expired') then
    insert into public.notifications(recipient_id, request_id, channel, kind, status, event_key)
    values (new.recipient_id, new.request_id, 'in_app', new.kind, 'queued', new.event_key)
    on conflict (recipient_id, kind, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function blood_mail_private.inbox_status_event() from public, anon, authenticated, service_role;
create trigger inbox_status_event after insert on blood_mail_private.alerts
  for each row execute function blood_mail_private.inbox_status_event();
