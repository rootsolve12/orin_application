-- System health is for super admins only and returns real counts.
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
insert into public.colleges (id, name, slug) values ('9a000000-0000-0000-0000-000000000001', 'Health College', 'health-college');
insert into auth.users (id, email) values
  ('9a000000-0000-0000-0000-0000000000a1', 'root@h.test'),
  ('9a000000-0000-0000-0000-0000000000b1', 'st@h.test');
update public.profiles set role = 'super_admin' where id = '9a000000-0000-0000-0000-0000000000a1';
insert into public.events (id, college_id, created_by, title, status) values
  ('9a000000-0000-0000-0000-0000000000e1', '9a000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-0000000000a1', 'Waiting Fest', 'pending_approval');

select pg_temp.act_as('9a000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.admin_system_health()$$, 'student reads health');
select pg_temp.act_as(null);
select pg_temp.expect_error($$select public.admin_system_health()$$, 'anon reads health');

select pg_temp.act_as('9a000000-0000-0000-0000-0000000000a1');
do $$
declare h jsonb := public.admin_system_health();
begin
  assert (h ->> 'events_awaiting_approval')::int = 1, 'one event awaiting approval';
  assert (h ->> 'database_mb')::numeric > 0, 'database size reported';
  assert (h -> 'reminder_job_scheduled') is not null, 'job flag present';
end $$;
