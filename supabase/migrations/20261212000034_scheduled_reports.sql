-- Scheduled reports: a saved report can repeat weekly or monthly. When it is due, the admin who saved it
-- gets an in-app notification that opens the report with current numbers, ready to download as CSV.
-- Times follow India Standard Time: Monday 09:00 for weekly, the 1st at 09:00 for monthly.

alter table public.saved_reports
  add column schedule text not null default 'off' check (schedule in ('off', 'weekly', 'monthly')),
  add column next_run_at timestamptz,
  add column last_notified_at timestamptz;
create index saved_reports_due_idx on public.saved_reports (next_run_at) where schedule <> 'off';

create or replace function public.next_report_run(p_schedule text, p_after timestamptz)
returns timestamptz language sql immutable set search_path = '' as $$
  select case p_schedule
    when 'weekly' then (date_trunc('week', p_after at time zone 'Asia/Kolkata') + interval '7 days 9 hours') at time zone 'Asia/Kolkata'
    when 'monthly' then (date_trunc('month', p_after at time zone 'Asia/Kolkata') + interval '1 month 9 hours') at time zone 'Asia/Kolkata'
    else null
  end
$$;

create or replace function public.set_report_schedule(p_report uuid, p_schedule text)
returns public.saved_reports language plpgsql security definer set search_path = '' as $$
declare r public.saved_reports;
begin
  if p_schedule not in ('off', 'weekly', 'monthly') then raise exception 'Unknown schedule'; end if;
  select * into r from public.saved_reports where id = p_report for update;
  if not found or not public.is_college_admin(r.college_id) then raise exception 'Report not found'; end if;
  update public.saved_reports
     set schedule = p_schedule, next_run_at = public.next_report_run(p_schedule, now())
   where id = p_report
  returning * into r;
  return r;
end $$;

create or replace function public.send_scheduled_reports(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.saved_reports; sent integer := 0;
begin
  for r in
    select * from public.saved_reports
     where schedule <> 'off' and next_run_at is not null and next_run_at <= p_now
     for update skip locked
  loop
    perform public.notify(
      r.created_by, 'report_ready',
      format('Your %s report "%s" is ready', r.schedule, r.name),
      'Open it to see current numbers and download the CSV.',
      '/college/reports?report=' || r.id
    );
    update public.saved_reports
       set last_notified_at = p_now, next_run_at = public.next_report_run(r.schedule, p_now)
     where id = r.id;
    sent := sent + 1;
  end loop;
  return sent;
end $$;

revoke execute on function public.send_scheduled_reports(timestamptz) from public, anon, authenticated;
revoke execute on function public.set_report_schedule(uuid, text) from public, anon;
grant execute on function public.set_report_schedule(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('orin-scheduled-reports', '5 * * * *', 'select public.send_scheduled_reports()');
  end if;
end $$;
