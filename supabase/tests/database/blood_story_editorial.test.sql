begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email, email_confirmed_at, aud, role) values
 ('00000000-0000-4000-a327-000000000001', 'story-admin@example.test', now(), 'authenticated', 'authenticated'),
 ('00000000-0000-4000-a327-000000000002', 'story-user@example.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, role) values
 ('00000000-0000-4000-a327-000000000001', 'Synthetic Admin', 'admin'),
 ('00000000-0000-4000-a327-000000000002', 'Synthetic User', 'user');
insert into blood_stories_private.stories (id, source_url, publisher, source_title) values
 ('00000000-0000-4000-b327-000000000001', 'https://example.test/story', 'Synthetic publisher', 'Synthetic headline');

select is((select count(*) from public.get_featured_blood_stories()), 6::bigint, 'six existing stories preserved');
select ok(not has_table_privilege('authenticated', 'blood_stories_private.stories', 'select'), 'private table not directly readable');
select ok(not has_function_privilege('authenticated', 'public.ingest_blood_stories(jsonb)', 'execute'), 'users cannot ingest');
select ok(not has_function_privilege('anon', 'public.list_blood_story_queue(text,integer)', 'execute'), 'guests cannot read queue');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a327-000000000002","role":"authenticated"}', true);
select throws_ok($$select * from public.list_blood_story_queue('pending')$$, '42501', null, 'non-admin cannot read queue');
select throws_ok($$select public.review_blood_story('00000000-0000-4000-b327-000000000001','reject',null,null,null,null,null,false)$$,
  '42501', null, 'non-admin cannot review');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a327-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.list_blood_story_queue('pending')), 1::bigint, 'admin sees pending queue');
select throws_ok($$select public.review_blood_story('00000000-0000-4000-b327-000000000001','feature','Title','Summary','Category',null,null,false)$$,
  '22023', null, 'full featured list requires replacement');
select throws_ok($$select public.review_blood_story('00000000-0000-4000-b327-000000000001','feature','Title','Summary','Category','https://example.test/image.jpg','Image',false)$$,
  '22023', null, 'unverified images cannot be featured');
reset role;
select set_config('test.replaced', (select id::text from blood_stories_private.stories where position = 1), true);
set local role authenticated;
select lives_ok(format($$select public.review_blood_story('00000000-0000-4000-b327-000000000001','feature','Title','Summary','Category',null,null,false,%L::uuid)$$,
  current_setting('test.replaced')), 'admin replaces selected story');
select is((select count(*) from public.get_featured_blood_stories()), 6::bigint, 'replacement keeps six slots');
select is((select count(*) from public.list_blood_story_queue('archived')), 1::bigint, 'replaced story archived');
reset role;
select is((select count(*) from blood_stories_private.review_log), 1::bigint, 'review logged');
select is(public.ingest_blood_stories('[{"url":"https://www.dawn.com/test-story","publisher":"Dawn","title":"Blood shortage"}]'::jsonb), 1, 'worker inserts relevant source');
select is(public.ingest_blood_stories('[{"url":"https://www.dawn.com/test-story","publisher":"Dawn","title":"Blood shortage"}]'::jsonb), 0, 'collection deduplicates');
select is(public.ingest_blood_stories('[{"url":"https://example.test/other","publisher":"Dawn","title":"Other"}]'::jsonb), 0, 'off-domain sources rejected');
select * from finish();
rollback;
