begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,aud,role) values
 ('00000000-0000-4000-a210-000000000001','retry-profile@example.test',now(),'authenticated','authenticated'),
 ('00000000-0000-4000-a210-000000000002','other-profile@example.test',now(),'authenticated','authenticated');
insert into public.profiles(id,full_name,phone) values
 ('00000000-0000-4000-a210-000000000002','Synthetic Other','+923000000002');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a210-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$insert into public.profiles(id,full_name,phone)
  values('00000000-0000-4000-a210-000000000001','Synthetic First','+923000000001')
  on conflict(id) do nothing$$,'authenticated initial insert with ignore-conflict works');
select lives_ok($$insert into public.profiles(id,full_name,phone)
  values('00000000-0000-4000-a210-000000000001','Synthetic Retry','+923000000001')
  on conflict(id) do nothing$$,'repeated create is safe with existing column grants');
select lives_ok($$update public.profiles set full_name='Synthetic Retry',phone='+923000000001'
  where id='00000000-0000-4000-a210-000000000001'$$,'retry can update only editable own fields');
select is((select full_name from public.profiles where id=auth.uid()),'Synthetic Retry','retry persists latest values');
select throws_ok($$update public.profiles set phone='+923000000002' where id=auth.uid()$$,
  '23505',null,'another profile phone still cannot be claimed');
select throws_ok($$insert into public.profiles(id,full_name,phone)
  values('00000000-0000-4000-a210-000000000002','Attempted overwrite','+923000000001')
  on conflict(id) do nothing$$,'42501',null,'ignore-conflict cannot bypass another user ownership');
select throws_ok($$update public.profiles set role='admin' where id=auth.uid()$$,
  '42501',null,'retry does not grant role changes');
reset role;
select is((select full_name from public.profiles where id='00000000-0000-4000-a210-000000000002'),
  'Synthetic Other','other profile remains unchanged');
select * from finish();
rollback;
