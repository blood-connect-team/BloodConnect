begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select ok(has_function_privilege('anon','public.public_stats()','EXECUTE'), 'public aggregate is callable');
select is((select donor_count from public.public_stats()), (select count(*) from public.donors), 'donor total matches');
select is((select fulfilled_count from public.public_stats()), (select count(*) from public.blood_requests where status='fulfilled'), 'fulfilled total matches');
select is((select pg_get_function_result('public.public_stats()'::regprocedure)),
 'TABLE(donor_count bigint, fulfilled_count bigint)', 'only aggregate counts are returned');
select * from finish();
rollback;
