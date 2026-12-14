-- Behaviour tests for change_my_college.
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
insert into public.colleges (id, name, slug, status) values
  ('90000000-0000-0000-0000-000000000001', 'First College', 'first-college-cc', 'active'),
  ('90000000-0000-0000-0000-000000000002', 'Second College', 'second-college-cc', 'active'),
  ('90000000-0000-0000-0000-000000000003', 'Closed College', 'closed-college-cc', 'suspended');
insert into auth.users (id, email) values
  ('90000000-0000-0000-0000-0000000000a1', 'stu@cc.test'),
  ('90000000-0000-0000-0000-0000000000a2', 'org@cc.test');
update public.profiles set role = 'organizer', college_id = '90000000-0000-0000-0000-000000000001'
 where id = '90000000-0000-0000-0000-0000000000a2';

-- A student with no college picks one, then moves to another
select pg_temp.act_as('90000000-0000-0000-0000-0000000000a1');
select public.change_my_college('90000000-0000-0000-0000-000000000001');
select public.change_my_college('90000000-0000-0000-0000-000000000002');
do $$ begin
  assert (select college_id from public.profiles where id = '90000000-0000-0000-0000-0000000000a1') = '90000000-0000-0000-0000-000000000002', 'college changed';
end $$;

-- Direct writes stay blocked, and inactive colleges are refused
select pg_temp.expect_error($$update public.profiles set college_id = '90000000-0000-0000-0000-000000000001' where id = '90000000-0000-0000-0000-0000000000a1'$$, 'direct college write');
select pg_temp.expect_error($$select public.change_my_college('90000000-0000-0000-0000-000000000003')$$, 'inactive college');

-- Organizers keep their college; signed-out callers are refused
select pg_temp.act_as('90000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$select public.change_my_college('90000000-0000-0000-0000-000000000002')$$, 'organizer change');
select pg_temp.act_as(null);
select pg_temp.expect_error($$select public.change_my_college('90000000-0000-0000-0000-000000000002')$$, 'anon change');

reset role;
do $$ begin
  assert exists (select 1 from public.audit_log where action = 'profile.college'), 'change is logged';
end $$;
select 'change_college_test passed';
