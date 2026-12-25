-- Save an inbox entry in the same transaction as each status event.
alter table public.notifications add column source_alert_id uuid unique;

create function blood_mail_private.queue_status_inbox()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind in ('accepted', 'withdrawn', 'cancelled', 'fulfilled', 'expired') then
    insert into public.notifications (recipient_id, request_id, channel, kind, source_alert_id)
    values (new.recipient_id, new.request_id, 'in_app', new.kind, new.id)
    on conflict (source_alert_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger queue_status_inbox_after_alert
after insert on blood_mail_private.alerts
for each row execute function blood_mail_private.queue_status_inbox();

revoke all on function blood_mail_private.queue_status_inbox() from public, anon, authenticated, service_role;
