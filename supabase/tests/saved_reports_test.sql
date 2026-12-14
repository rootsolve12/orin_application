-- Saved reports belong to one college and only its admins can read or change them.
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
  ('9b000000-0000-0000-0000-000000000001', 'Report College', 'report-college'),
  ('9b000000-0000-0000-0000-000000000002', 'Other Report College', 'other-report-college');
insert into auth.users (id, email) values
  ('9b000000-0000-0000-0000-0000000000a1', 'admin@r.test'),
  ('9b000000-0000-0000-0000-0000000000a2', 'other@r.test'),
  ('9b000000-0000-0000-0000-0000000000b1', 'st@r.test');
update public.profiles set role = 'college_admin', college_id = '9b000000-0000-0000-0000-000000000001' where id = '9b000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'college_admin', college_id = '9b000000-0000-0000-0000-000000000002' where id = '9b000000-0000-0000-0000-0000000000a2';
update public.profiles set college_id = '9b000000-0000-0000-0000-000000000001' where id = '9b000000-0000-0000-0000-0000000000b1';

select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$insert into public.saved_reports (college_id, name, dataset) values ('9b000000-0000-0000-0000-000000000001', 'Student made', 'events')$$, 'student saves');

select pg_temp.act_as('9b000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$insert into public.saved_reports (college_id, name, dataset) values ('9b000000-0000-0000-0000-000000000001', 'Foreign', 'events')$$, 'foreign admin saves');

select pg_temp.act_as('9b000000-0000-0000-0000-0000000000a1');
insert into public.saved_reports (id, college_id, name, dataset, hidden_columns, search, date_from)
values ('9b000000-0000-0000-0000-000000000f01', '9b000000-0000-0000-0000-000000000001', 'Spring events', 'events', array['venue'], 'hack', '2026-01-01');
select pg_temp.expect_error($$insert into public.saved_reports (college_id, name, dataset) values ('9b000000-0000-0000-0000-000000000001', ' spring EVENTS ', 'events')$$, 'duplicate name');
select pg_temp.expect_error($$insert into public.saved_reports (college_id, name, dataset, date_from, date_to) values ('9b000000-0000-0000-0000-000000000001', 'Backwards', 'events', '2026-05-01', '2026-01-01')$$, 'dates backwards');
do $$ begin assert (select count(*) from public.saved_reports) = 1, 'admin sees own report'; end $$;

select pg_temp.act_as('9b000000-0000-0000-0000-0000000000a2');
do $$ begin assert (select count(*) from public.saved_reports) = 0, 'foreign admin sees none'; end $$;
delete from public.saved_reports where id = '9b000000-0000-0000-0000-000000000f01';
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000a1');
do $$ begin assert (select count(*) from public.saved_reports) = 1, 'foreign admin could not delete it'; end $$;
delete from public.saved_reports where id = '9b000000-0000-0000-0000-000000000f01';
do $$ begin assert (select count(*) from public.saved_reports) = 0, 'owner deletes it'; end $$;
