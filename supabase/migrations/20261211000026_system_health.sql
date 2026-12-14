-- System health for super admins: database size, queue depths, notification volume and
-- whether the reminder job is scheduled and succeeding.

create or replace function public.admin_system_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_job_scheduled boolean := false;
  v_job_last_status text;
  v_job_last_run timestamptz;
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;

  if to_regclass('cron.job') is not null then
    execute $q$select exists (select 1 from cron.job where command ilike '%send_round_reminders%' and active)$q$ into v_job_scheduled;
    if to_regclass('cron.job_run_details') is not null then
      execute $q$select status, start_time from cron.job_run_details where command ilike '%send_round_reminders%' order by start_time desc limit 1$q$
        into v_job_last_status, v_job_last_run;
    end if;
  end if;

  return jsonb_build_object(
    'database_mb', (select round(pg_database_size(current_database()) / 1048576.0, 1)),
    'notifications_24h', (select count(*) from public.notifications where created_at > now() - interval '24 hours'),
    'notifications_unread', (select count(*) from public.notifications where read_at is null),
    'audit_24h', (select count(*) from public.audit_log where created_at > now() - interval '24 hours'),
    'events_awaiting_approval', (select count(*) from public.events where status = 'pending_approval'),
    'oldest_approval_hours', (select round(extract(epoch from now() - min(updated_at)) / 3600.0, 1) from public.events where status = 'pending_approval'),
    'organizer_requests_pending', (select count(*) from public.organizer_requests where status = 'pending'),
    'college_requests_pending', (select count(*) from public.college_admin_requests where status = 'pending'),
    'open_flags', (select count(*) from public.event_flags where status = 'open'),
    'open_tickets', (select count(*) from public.support_tickets where status <> 'resolved'),
    'reminders_sent_24h', (select count(*) from public.round_reminders_sent where sent_at > now() - interval '24 hours'),
    'last_reminder_at', (select max(sent_at) from public.round_reminders_sent),
    'reminder_job_scheduled', v_job_scheduled,
    'reminder_job_last_status', v_job_last_status,
    'reminder_job_last_run', v_job_last_run
  );
end $$;
grant execute on function public.admin_system_health() to authenticated;
revoke execute on function public.admin_system_health() from anon, public;
