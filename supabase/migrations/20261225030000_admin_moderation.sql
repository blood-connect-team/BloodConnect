-- Admin moderation: hidden requests, private moderation queue, and audit log (#33).

alter table public.blood_requests
  add column is_hidden boolean not null default false;

-- Exclude admin-hidden requests from donor matching.
create or replace function public.get_active_requests_for_me()
returns table (
  id uuid,
  blood_group public.blood_group,
  blood_component public.blood_component,
  units_needed smallint,
  city text,
  hospital_name text,
  urgency public.urgency_level,
  needed_by timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  my_response public.response_status,
  notes text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    r.blood_group,
    r.blood_component,
    r.units_needed,
    c.name,
    r.hospital_name,
    r.urgency,
    r.needed_by,
    least(r.expires_at, coalesce(r.needed_by, r.expires_at)),
    r.created_at,
    resp.status,
    r.notes
  from public.donors d
  join public.blood_requests r on r.requester_id <> d.profile_id
  join public.cities c on c.id = r.city_id
  left join public.request_responses resp on resp.request_id = r.id and resp.donor_id = d.profile_id
  where d.profile_id = (select auth.uid())
    and r.status = 'active'
    and not r.is_hidden
    and r.expires_at > now()
    and (r.needed_by is null or r.needed_by > now())
    and (
      resp.status = 'accepted'
      or (
        c.is_active
        and c.name = 'Karachi'
        and r.city_id = d.city_id
        and r.blood_group = d.blood_group
        and d.available
        and (d.available_from is null or d.available_from <= current_date)
      )
    )
  order by case r.urgency when 'critical' then 0 when 'high' then 1 else 2 end, r.created_at desc, r.id;
$$;
revoke all on function public.get_active_requests_for_me() from public, anon;
grant execute on function public.get_active_requests_for_me() to authenticated;

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('dismiss_report', 'mark_reviewed', 'hide_request', 'close_request')),
  report_id uuid references public.reports(id) on delete set null,
  request_id uuid references public.blood_requests(id) on delete set null,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public, anon, authenticated;
grant select on public.admin_audit_logs to authenticated;

create policy "Admin audit logs: admins read only"
  on public.admin_audit_logs for select to authenticated
  using ((select public.is_admin()));

-- Admin-only private reports queue (excludes reporter identity).
create function public.list_moderation_reports(p_status text default null)
returns table (
  report_id uuid,
  report_status text,
  reason text,
  details text,
  report_created_at timestamptz,
  request_id uuid,
  hospital_name text,
  blood_group public.blood_group,
  urgency public.urgency_level,
  city text,
  request_status public.request_status,
  is_hidden boolean,
  request_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select
    rep.id,
    rep.status,
    rep.reason,
    rep.details,
    rep.created_at,
    req.id,
    req.hospital_name,
    req.blood_group,
    req.urgency,
    c.name,
    req.status,
    req.is_hidden,
    req.created_at
  from public.reports rep
  join public.blood_requests req on req.id = rep.request_id
  join public.cities c on c.id = req.city_id
  where p_status is null or rep.status = p_status
  order by case rep.status when 'open' then 0 when 'reviewed' then 1 else 2 end, rep.created_at desc;
end;
$$;
revoke all on function public.list_moderation_reports(text) from public, anon;
grant execute on function public.list_moderation_reports(text) to authenticated;

-- Admin-only explicit moderation action with audit logging.
create function public.moderate_reported_request(p_report_id uuid, p_action text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_request_id uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_action not in ('dismiss_report', 'mark_reviewed', 'hide_request', 'close_request') then
    raise exception 'Invalid moderation action.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Note must be 500 characters or less.' using errcode = '22023';
  end if;

  select request_id into v_request_id from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;

  if p_action = 'dismiss_report' then
    update public.reports set status = 'dismissed' where id = p_report_id;
  elsif p_action = 'mark_reviewed' then
    update public.reports set status = 'reviewed' where id = p_report_id;
  elsif p_action = 'hide_request' then
    update public.blood_requests set is_hidden = true where id = v_request_id;
    update public.reports set status = 'actioned' where id = p_report_id;
  elsif p_action = 'close_request' then
    update public.blood_requests set status = 'cancelled' where id = v_request_id;
    update public.reports set status = 'actioned' where id = p_report_id;
  end if;

  insert into public.admin_audit_logs (admin_id, action, report_id, request_id, note)
  values (v_admin, p_action, p_report_id, v_request_id, v_note);

  return jsonb_build_object(
    'reportId', p_report_id,
    'requestId', v_request_id,
    'action', p_action
  );
end;
$$;
revoke all on function public.moderate_reported_request(uuid, text, text) from public, anon;
grant execute on function public.moderate_reported_request(uuid, text, text) to authenticated;
