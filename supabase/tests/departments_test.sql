-- Departments: college admins manage them; members point at their own college's; rollup counts events.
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
insert into public.colleges (id, name, slug) values
  ('97000000-0000-0000-0000-000000000001', 'Dept College', 'dept-college'),
  ('97000000-0000-0000-0000-000000000002', 'Other Dept College', 'other-dept-college');
insert into auth.users (id, email) values
  ('97000000-0000-0000-0000-0000000000a1', 'admin@d.test'),
  ('97000000-0000-0000-0000-0000000000b1', 'st@d.test'),
  ('97000000-0000-0000-0000-0000000000c1', 'otheradmin@d.test');
update public.profiles set role = 'college_admin', college_id = '97000000-0000-0000-0000-000000000001' where id = '97000000-0000-0000-0000-0000000000a1';
update public.profiles set college_id = '97000000-0000-0000-0000-000000000001' where id = '97000000-0000-0000-0000-0000000000b1';
update public.profiles set role = 'college_admin', college_id = '97000000-0000-0000-0000-000000000002' where id = '97000000-0000-0000-0000-0000000000c1';
insert into public.departments (id, college_id, name) values ('97000000-0000-0000-0000-0000000000d2', '97000000-0000-0000-0000-000000000002', 'Foreign Dept');

-- Students cannot create departments; admins of other colleges cannot either.
select pg_temp.act_as('97000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$insert into public.departments (college_id, name) values ('97000000-0000-0000-0000-000000000001', 'Sneaky')$$, 'student creates department');
select pg_temp.act_as('97000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$insert into public.departments (college_id, name) values ('97000000-0000-0000-0000-000000000001', 'Sneaky')$$, 'other admin creates department');

select pg_temp.act_as('97000000-0000-0000-0000-0000000000a1');
insert into public.departments (id, college_id, name) values ('97000000-0000-0000-0000-0000000000d1', '97000000-0000-0000-0000-000000000001', 'Computer Science');
select pg_temp.expect_error($$insert into public.departments (college_id, name) values ('97000000-0000-0000-0000-000000000001', ' computer science ')$$, 'duplicate name');

-- A student sees and picks a department of their college only.
select pg_temp.act_as('97000000-0000-0000-0000-0000000000b1');
do $$ begin
  assert (select count(*) from public.departments) = 1, 'student sees only their college departments';
end $$;
update public.profiles set department_id = '97000000-0000-0000-0000-0000000000d1' where id = '97000000-0000-0000-0000-0000000000b1';
select pg_temp.expect_error($$update public.profiles set department_id = '97000000-0000-0000-0000-0000000000d2' where id = '97000000-0000-0000-0000-0000000000b1'$$, 'foreign department');
select pg_temp.expect_error($$select * from public.department_rollup()$$, 'student reads rollup');

-- An event in the department shows up in the rollup.
reset role;
insert into public.events (id, college_id, created_by, title, status, department_id) values
  ('97000000-0000-0000-0000-0000000000e1', '97000000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-0000000000a1', 'CS Fest', 'completed', '97000000-0000-0000-0000-0000000000d1');
insert into public.registrations (event_id, user_id, status) values
  ('97000000-0000-0000-0000-0000000000e1', '97000000-0000-0000-0000-0000000000b1', 'approved');
select pg_temp.expect_error($$update public.events set department_id = '97000000-0000-0000-0000-0000000000d2' where id = '97000000-0000-0000-0000-0000000000e1'$$, 'event with foreign department');

select pg_temp.act_as('97000000-0000-0000-0000-0000000000a1');
do $$
declare r record;
begin
  select * into r from public.department_rollup() where name = 'Computer Science';
  assert r.students = 1, 'one student';
  assert r.events = 1, 'one event';
  assert r.completed_events = 1, 'one completed event';
  assert r.registrations = 1, 'one registration';
end $$;
