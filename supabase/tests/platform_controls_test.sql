-- Suspension, maintenance and flags are super-admin only; suspended accounts cannot take part.
\set ON_ERROR_STOP 1
create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL: expected an error: %', p_label;
exception
  when raise_exception then
    if sqlerrm like 'FAIL:%' then raise; end if;
  when others then null;
end $$;

reset role;
insert into public.colleges (id, name, slug) values ('98000000-0000-0000-0000-000000000001', 'Ctl College', 'ctl-college');
insert into auth.users (id, email) values
  ('98000000-0000-0000-0000-0000000000a1', 'root@p.test'),
  ('98000000-0000-0000-0000-0000000000b1', 'st@p.test'),
  ('98000000-0000-0000-0000-0000000000b2', 'st2@p.test');
update public.profiles set role = 'super_admin' where id = '98000000-0000-0000-0000-0000000000a1';
update public.profiles set college_id = '98000000-0000-0000-0000-000000000001' where id in ('98000000-0000-0000-0000-0000000000b1', '98000000-0000-0000-0000-0000000000b2');
insert into public.events (id, college_id, created_by, title, status, starts_at) values
  ('98000000-0000-0000-0000-0000000000e1', '98000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-0000000000a1', 'Ctl Fest', 'published', now() + interval '7 days');

-- Anyone can read the platform status; students cannot change anything.
select pg_temp.act_as(null);
do $$ begin
  assert (select (public.platform_status() ->> 'maintenance')::boolean) = false, 'maintenance off by default';
  assert (select (public.platform_status() -> 'flags' ->> 'circles')::boolean) = true, 'circles on by default';
end $$;
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.admin_set_maintenance(true, 'x')$$, 'student sets maintenance');
select pg_temp.expect_error($$select public.admin_set_flag('circles', false)$$, 'student sets flag');
select pg_temp.expect_error($$select public.admin_set_suspended('98000000-0000-0000-0000-0000000000b2', true, 'because')$$, 'student suspends');
select pg_temp.expect_error($$update public.profiles set suspended_at = now() where id = '98000000-0000-0000-0000-0000000000b1'$$, 'student edits suspension');
do $$ begin
  assert (select count(*) from public.platform_settings) = 0, 'settings table is not readable directly';
end $$;

-- The super admin flips things and the status reflects it.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000a1');
select public.admin_set_maintenance(true, 'Back soon');
select public.admin_set_flag('careers', false);
select pg_temp.expect_error($$select public.admin_set_flag('nonsense', true)$$, 'unknown flag');
select pg_temp.expect_error($$select public.admin_set_suspended('98000000-0000-0000-0000-0000000000a1', true, 'self')$$, 'suspend self');
select pg_temp.expect_error($$select public.admin_set_suspended('98000000-0000-0000-0000-0000000000b1', true, '')$$, 'suspend without reason');
select public.admin_set_suspended('98000000-0000-0000-0000-0000000000b1', true, 'Spam registrations');
select pg_temp.act_as(null);
do $$ begin
  assert (select (public.platform_status() ->> 'maintenance')::boolean) = true, 'maintenance on';
  assert (select public.platform_status() ->> 'maintenance_message') = 'Back soon', 'message';
  assert (select (public.platform_status() -> 'flags' ->> 'careers')::boolean) = false, 'careers off';
end $$;

-- The suspended student cannot register; the other student can.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b1');
do $$ begin
  perform public.register_solo('98000000-0000-0000-0000-0000000000e1');
  raise exception 'FAIL: suspended student registered';
exception when others then
  if sqlerrm not like '%suspended%' then raise exception 'FAIL: wrong error: %', sqlerrm; end if;
end $$;
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b2');
select public.register_solo('98000000-0000-0000-0000-0000000000e1');

-- Restoring lets them back in.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000a1');
select public.admin_set_suspended('98000000-0000-0000-0000-0000000000b1', false);
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b1');
select public.register_solo('98000000-0000-0000-0000-0000000000e1');
