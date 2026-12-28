-- Editorial content is private until explicitly featured by an app admin.
create schema blood_stories_private;
revoke all on schema blood_stories_private from public, anon, authenticated, service_role;

create table blood_stories_private.stories (
  id uuid primary key default gen_random_uuid(),
  source_url text not null unique check (source_url ~ '^https://'),
  publisher text not null check (char_length(publisher) between 1 and 120),
  source_title text not null check (char_length(source_title) between 1 and 300),
  title text check (char_length(title) between 1 and 200),
  summary text check (char_length(summary) between 1 and 1000),
  category text not null default 'Blood awareness' check (char_length(category) <= 80),
  image_url text check (image_url ~ '^https://'),
  image_alt text check (char_length(image_alt) <= 200),
  image_rights_confirmed boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'featured', 'archived', 'rejected')),
  position smallint check (position between 1 and 6),
  published_at timestamptz,
  collected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'featured') = (position is not null)),
  check (status <> 'featured' or (title is not null and summary is not null))
);
create unique index blood_story_position on blood_stories_private.stories(position) where position is not null;
create index blood_story_queue on blood_stories_private.stories(status, collected_at desc);
create table blood_stories_private.review_log (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references blood_stories_private.stories(id),
  admin_id uuid not null references public.profiles(id),
  action text not null,
  replaced_id uuid references blood_stories_private.stories(id),
  created_at timestamptz not null default now()
);
create table blood_stories_private.worker_key (
  singleton boolean primary key default true check (singleton),
  token text not null
);
insert into blood_stories_private.worker_key(token) values (encode(extensions.gen_random_bytes(32), 'hex'));
alter table blood_stories_private.stories enable row level security;
alter table blood_stories_private.review_log enable row level security;
alter table blood_stories_private.worker_key enable row level security;
revoke all on all tables in schema blood_stories_private from public, anon, authenticated, service_role;

create function public.get_featured_blood_stories()
returns table (id uuid, title text, summary text, category text, publisher text, url text, image text, "imageAlt" text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.summary, s.category, s.publisher, s.source_url, s.image_url, s.image_alt
  from blood_stories_private.stories s where s.status = 'featured' order by s.position;
$$;
revoke all on function public.get_featured_blood_stories() from public;
grant execute on function public.get_featured_blood_stories() to anon, authenticated;

create function public.list_blood_story_queue(p_status text, p_offset integer default 0)
returns table (id uuid, source_url text, publisher text, source_title text, title text, summary text,
  category text, image_url text, image_alt text, image_rights_confirmed boolean, status text,
  "position" smallint, published_at timestamptz, collected_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Admin access required.' using errcode = '42501'; end if;
  if p_status not in ('pending', 'featured', 'archived', 'rejected') or p_offset < 0 then
    raise exception 'Invalid queue filter.' using errcode = '22023';
  end if;
  return query select s.id, s.source_url, s.publisher, s.source_title, s.title, s.summary, s.category,
    s.image_url, s.image_alt, s.image_rights_confirmed, s.status, s.position, s.published_at, s.collected_at
  from blood_stories_private.stories s where s.status = p_status
  order by case when s.status = 'featured' then s.position end, s.collected_at desc, s.id
  limit 50 offset p_offset;
end;
$$;
revoke all on function public.list_blood_story_queue(text, integer) from public, anon;
grant execute on function public.list_blood_story_queue(text, integer) to authenticated;

create function public.review_blood_story(p_id uuid, p_action text, p_title text, p_summary text,
  p_category text, p_image_url text, p_image_alt text, p_rights boolean, p_replace uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare slot smallint; current_status text;
begin
  if not (select public.is_admin()) then raise exception 'Admin access required.' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(327, 1);
  select s.status, s.position into current_status, slot from blood_stories_private.stories s where s.id = p_id for update;
  if not found then raise exception 'Story not found.' using errcode = '22023'; end if;
  if p_action is null or p_action not in ('feature', 'reject', 'archive') then raise exception 'Invalid action.' using errcode = '22023'; end if;
  if p_action = 'feature' then
    if nullif(btrim(p_title), '') is null or nullif(btrim(p_summary), '') is null
      or nullif(btrim(p_category), '') is null then raise exception 'Title, summary and category are required.' using errcode = '22023'; end if;
    if nullif(btrim(p_image_url), '') is not null and
      (not coalesce(p_rights, false) or nullif(btrim(p_image_alt), '') is null) then
      raise exception 'Confirm image rights and provide image description.' using errcode = '22023';
    end if;
    if p_replace is not null then
      if current_status = 'featured' or p_replace = p_id then raise exception 'Invalid replacement.' using errcode = '22023'; end if;
      select s.position into slot from blood_stories_private.stories s where s.id = p_replace and s.status = 'featured' for update;
      if not found then raise exception 'Featured story changed. Refresh and try again.' using errcode = '22023'; end if;
      update blood_stories_private.stories set status = 'archived', position = null, updated_at = now() where id = p_replace;
    elsif slot is null then
      select n::smallint into slot from generate_series(1, 6) n
      where not exists (select 1 from blood_stories_private.stories s where s.position = n) order by n limit 1;
      if slot is null then raise exception 'Choose a featured story to replace.' using errcode = '22023'; end if;
    end if;
    update blood_stories_private.stories set title = btrim(p_title), summary = btrim(p_summary),
      category = btrim(p_category), image_url = nullif(btrim(p_image_url), ''),
      image_alt = nullif(btrim(p_image_alt), ''), image_rights_confirmed = coalesce(p_rights, false),
      status = 'featured', position = slot, published_at = now(), updated_at = now() where id = p_id;
  else
    update blood_stories_private.stories set status = case when p_action = 'reject' then 'rejected' else 'archived' end,
      position = null, updated_at = now() where id = p_id;
  end if;
  insert into blood_stories_private.review_log(story_id, admin_id, action, replaced_id)
    values (p_id, auth.uid(), p_action, p_replace);
end;
$$;
revoke all on function public.review_blood_story(uuid, text, text, text, text, text, text, boolean, uuid) from public, anon;
grant execute on function public.review_blood_story(uuid, text, text, text, text, text, text, boolean, uuid) to authenticated;

-- Only the scheduled Edge worker may insert unreviewed source headlines.
create function public.ingest_blood_stories(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare inserted integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Invalid collection batch.' using errcode = '22023';
  end if;
  insert into blood_stories_private.stories(source_url, publisher, source_title)
  select x.url, x.publisher, x.title from jsonb_array_elements(p_rows) with ordinality as e(value, ordinal)
  cross join lateral jsonb_to_record(e.value) as x(url text, publisher text, title text)
  where x.url ~ '^https://(www[.]who[.]int|www[.]dawn[.]com|www[.]england[.]nhs[.]uk)/'
    and char_length(x.url) <= 1000 and char_length(x.title) between 1 and 300
    and x.publisher in ('WHO', 'Dawn', 'NHS England')
    and not exists (select 1 from blood_stories_private.stories s where s.source_url = x.url)
  order by e.ordinal limit 20
  on conflict (source_url) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;
revoke all on function public.ingest_blood_stories(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_blood_stories(jsonb) to service_role;

create function public.verify_blood_story_worker(p_time text, p_signature text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare token text; expected text;
begin
  if p_time is null or p_time !~ '^[0-9]{10}$' or p_signature is null or p_signature !~ '^[a-f0-9]{64}$' then return false; end if;
  if abs(extract(epoch from now()) - p_time::bigint) > 300 then return false; end if;
  select k.token into token from blood_stories_private.worker_key k where singleton;
  expected := encode(extensions.hmac(convert_to('blood-stories-v1:' || p_time, 'UTF8'), decode(token, 'hex'), 'sha256'), 'hex');
  return coalesce(expected = p_signature, false);
end;
$$;
revoke all on function public.verify_blood_story_worker(text, text) from public, anon, authenticated;
grant execute on function public.verify_blood_story_worker(text, text) to service_role;

create function blood_stories_private.wake_collector()
returns boolean language plpgsql security definer set search_path = '' as $$
declare project_ref text; gateway text; token text; signed_at text; signature text; payload text; claims jsonb;
begin
  select decrypted_secret into gateway from vault.decrypted_secrets where name = 'blood_email_gateway_jwt';
  if gateway is null or gateway !~ '^eyJ[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$' then return false; end if;
  payload := translate(split_part(gateway, '.', 2), '-_', '+/');
  claims := convert_from(decode(rpad(payload, ((length(payload) + 3) / 4) * 4, '='), 'base64'), 'UTF8')::jsonb;
  project_ref := claims->>'ref';
  if claims->>'role' is distinct from 'anon' or project_ref is null or project_ref !~ '^[a-z0-9]{20}$' then return false; end if;
  select k.token into token from blood_stories_private.worker_key k where singleton;
  signed_at := floor(extract(epoch from now()))::bigint::text;
  signature := encode(extensions.hmac(convert_to('blood-stories-v1:' || signed_at, 'UTF8'), decode(token, 'hex'), 'sha256'), 'hex');
  perform net.http_post(url := 'https://' || project_ref || '.supabase.co/functions/v1/collect-blood-stories',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || gateway,
      'x-story-time', signed_at, 'x-story-signature', signature),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
  return true;
exception when others then
  return false;
end;
$$;
revoke all on function blood_stories_private.wake_collector() from public, anon, authenticated, service_role;
-- 09:00 Pakistan time. Reuses the configured public gateway JWT in Vault.
select cron.schedule('blood-stories-daily', '0 4 * * *', 'select blood_stories_private.wake_collector()');

-- Preserve the six existing featured stories on rollout. Image rights remain unverified.
insert into blood_stories_private.stories(source_url,publisher,source_title,title,summary,category,image_url,image_alt,image_rights_confirmed,status,position) values
('https://www.thefridaytimes.com/19-May-2023/thalassemia-patients-deprived-of-blood-transfusion-in-thatta-over-lack-of-supplies','The Friday Times','Families face a gap in blood supplies','Families face a gap in blood supplies','The Friday Times reported a week without transfusions for thalassaemia patients at the civil hospital in Makli, Thatta, during a blood supply shortage.','Blood shortage · Sindh · 2023','https://www.thefridaytimes.com/digital_images/large/2023-05-19/thalassemia-patients-deprived-of-blood-transfusion-in-thatta-over-lack-of-supplies-1687414057-3609.jpg','Image accompanying The Friday Times report on transfusion shortages in Thatta',false,'featured',1),
('https://www.dawn.com/news/1346543/lack-of-blood-donation-culture-in-country-puts-lives-at-risk','Dawn','When transfusions are delayed','When transfusions are delayed','Dawn reported that a Karachi thalassaemia centre had postponed scheduled transfusions because of a shortage of donations. Families were left waiting for blood to become available.','Blood shortage · Karachi',null,null,false,'featured',2),
('https://www.royalfree.nhs.uk/news/blood-donations-gave-me-my-life-back-north-mid-patient-urges-public-donate-national-blood-week','Royal Free London','Zehra’s life with regular transfusions','Zehra’s life with regular transfusions','Zehra was diagnosed with thalassaemia as a young child. Royal Free London shares how regular transfusions have been part of her life and why she encourages people to donate.','Thalassaemia story','https://www.royalfree.nhs.uk/application/files/4817/4980/3421/zehra_djelal_gokturk_Francis_Mate-Kole-rfl-500.jpg','Zehra with specialist nurse Francis Mate-Kole',false,'featured',3),
('https://www.blood.co.uk/why-give-blood/who-you-could-help/roanna/','NHS Blood and Transplant','Roanna’s experience of finding matched blood','Roanna’s experience of finding matched blood','Roanna describes living with thalassaemia and needing transfusions. NHS Blood and Transplant shares her experience of the difficulty of finding suitably matched blood.','Thalassaemia story','https://nhsbtdbe.blob.core.windows.net/umbraco-assets-corp/17960/roanna-cropped-square.jpg','Roanna receiving a blood transfusion',false,'featured',4),
('https://www.blood.co.uk/news-and-campaigns/the-donor/latest-stories/receiving-blood-let-me-be-there-for-my-children/','NHS Blood and Transplant','Ginny’s recovery after childbirth','Ginny’s recovery after childbirth','After a serious bleed following childbirth, Ginny received a transfusion. She shares how the treatment helped her recover and return to her children.','Patient story','https://nhsbtdbe.blob.core.windows.net/umbraco-assets-corp/24270/ginny-and-newborn.jpg','Ginny in hospital with her newborn son',false,'featured',5),
('https://www.who.int/health-topics/blood-transfusion-safety','World Health Organization','Why a steady blood supply matters','Why a steady blood supply matters','Blood may be needed during surgery, emergencies and complicated childbirth, as well as for some long-term conditions. Eligible volunteers help keep supplies available.','Blood awareness',null,null,false,'featured',6);
