-- Owners may change only the four agreed fields while a request is live.
revoke update (units_needed, notes, contact_phone) on public.blood_requests from authenticated;
create function public.edit_my_blood_request(
  p_request_id uuid, p_units smallint, p_needed_by timestamptz,
  p_notes text, p_contact_phone public.phone_e164
)
returns public.blood_requests
language plpgsql security definer set search_path = '' as $$
declare result public.blood_requests%rowtype;
  changed boolean;
  event_id uuid;
begin
  select * into result from public.blood_requests where id = p_request_id for update;
  if not found or (select auth.uid()) is null or result.requester_id <> (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Only the request owner can edit it.';
  end if;
  if result.status <> 'active' or result.expires_at <= now()
    or (result.needed_by is not null and result.needed_by <= now()) then
    raise exception using errcode = '42501', message = 'This request is no longer active.';
  end if;
  if p_units is null or p_units not between 1 and 10 or char_length(p_notes) > 500
    or p_contact_phone is null or (p_needed_by is not null and p_needed_by <= now()) then
    raise exception using errcode = '23514', message = 'Check the request details.';
  end if;
  changed := (result.units_needed, result.needed_by, result.notes, result.contact_phone)
    is distinct from (p_units, p_needed_by, nullif(btrim(p_notes), ''), p_contact_phone);
  if not changed then return result; end if;
  update public.blood_requests set units_needed = p_units, needed_by = p_needed_by,
    notes = nullif(btrim(p_notes), ''), contact_phone = p_contact_phone
    where id = p_request_id returning * into result;
  event_id := gen_random_uuid();
  insert into public.notifications (recipient_id, request_id, channel, kind, status, event_key)
    select x.donor_id, result.id, 'in_app', 'updated', 'queued', event_id
    from public.request_responses x where x.request_id = result.id and x.status = 'accepted'
    on conflict (recipient_id, kind, event_key) do nothing;
  return result;
end;
$$;
revoke all on function public.edit_my_blood_request(uuid, smallint, timestamptz, text, public.phone_e164) from public, anon;
grant execute on function public.edit_my_blood_request(uuid, smallint, timestamptz, text, public.phone_e164) to authenticated;
