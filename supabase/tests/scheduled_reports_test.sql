-- Scheduled saved reports.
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
  ('97000000-0000-0000-0000-000000000001', 'Report College', 'report-college'),
  ('97000000-0000-0000-0000-000000000002', 'Other Report College', 'other-report-college');
insert into auth.users (id, email) values
  ('97000000-0000-0000-0000-0000000000a1', 'admin@r.test'),
  ('97000000-0000-0000-0000-0000000000a2', 'otheradmin@r.test');
update public.profiles set role = 'college_admin', college_id = '97000000-0000-0000-0000-000000000001' where id = '97000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'college_admin', college_id = '97000000-0000-0000-0000-000000000002' where id = '97000000-0000-0000-0000-0000000000a2';

-- Next run times land on Monday 09:00 and the 1st 09:00, India time.
do $$
begin
  if public.next_report_run('weekly', '2026-12-09 12:00+05:30') <> '2026-12-14 09:00+05:30' then
    raise exception 'FAIL: weekly next run';
  end if;
  if public.next_report_run('monthly', '2026-12-09 12:00+05:30') <> '2027-01-01 09:00+05:30' then
    raise exception 'FAIL: monthly next run';
  end if;
  if public.next_report_run('off', now()) is not null then raise exception 'FAIL: off has no next run'; end if;
end $$;

select pg_temp.act_as('97000000-0000-0000-0000-0000000000a1');
insert into public.saved_reports (id, college_id, name, dataset)
  values ('97000000-0000-0000-0000-0000000000e1', '97000000-0000-0000-0000-000000000001', 'Weekly events', 'events');
do $$
declare r public.saved_reports;
begin
  r := public.set_report_schedule('97000000-0000-0000-0000-0000000000e1', 'weekly');
  if r.schedule <> 'weekly' or r.next_run_at is null then raise exception 'FAIL: schedule not set'; end if;
end $$;
select pg_temp.expect_error($$select public.set_report_schedule('97000000-0000-0000-0000-0000000000e1', 'hourly')$$, 'unknown schedule');
-- A plain update is still not allowed.
update public.saved_reports set schedule = 'monthly' where id = '97000000-0000-0000-0000-0000000000e1';
reset role;
do $$ begin
  if (select schedule from public.saved_reports where id = '97000000-0000-0000-0000-0000000000e1') <> 'weekly' then
    raise exception 'FAIL: direct update changed the schedule';
  end if;
end $$;

-- Another college's admin cannot schedule it, and students cannot run the sender.
select pg_temp.act_as('97000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$select public.set_report_schedule('97000000-0000-0000-0000-0000000000e1', 'monthly')$$, 'other college');
select pg_temp.expect_error($$select public.send_scheduled_reports()$$, 'sender is not callable');

-- When due, the creator is notified once and the next run moves forward.
reset role;
do $$
declare n integer; nxt timestamptz;
begin
  n := public.send_scheduled_reports(now() + interval '8 days');
  if n <> 1 then raise exception 'FAIL: expected one report sent, got %', n; end if;
  if (select count(*) from public.notifications where user_id = '97000000-0000-0000-0000-0000000000a1' and type = 'report_ready') <> 1 then
    raise exception 'FAIL: notification missing';
  end if;
  select next_run_at into nxt from public.saved_reports where id = '97000000-0000-0000-0000-0000000000e1';
  if nxt <= now() + interval '8 days' then raise exception 'FAIL: next run did not advance'; end if;
  n := public.send_scheduled_reports(now() + interval '8 days');
  if n <> 0 then raise exception 'FAIL: sent twice'; end if;
end $$;
