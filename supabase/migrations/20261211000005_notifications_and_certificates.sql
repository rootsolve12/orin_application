-- Orin notifications: who hears about what, automatically.
--   registration approved / rejected / waitlisted   (trigger on registrations)
--   results published for a round                  (trigger on round_outcomes)
--   certificate issued                              (trigger on certificates)
--   round opened, deadline in 24 hours              (send_round_reminders, every 15 minutes)

create or replace function public.notify_registration_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ev_title text;
begin
  if new.status is not distinct from old.status or new.status not in ('approved', 'rejected', 'waitlisted') then
    return new;
  end if;
  select title into ev_title from public.events where id = new.event_id;
  perform public.notify(
    new.user_id,
    'registration_' || new.status::text,
    case new.status
      when 'approved' then 'You’re in: ' || ev_title
      when 'rejected' then 'Your registration for ' || ev_title || ' wasn’t approved'
      else 'You’re on the waitlist for ' || ev_title
    end,
    null,
    '/events/' || new.event_id::text || '/workspace'
  );
  return new;
end $$;

create trigger registrations_notify after update of status on public.registrations
  for each row execute function public.notify_registration_status();

create or replace function public.notify_round_outcome()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if new.outcome = 'pending' or (tg_op = 'UPDATE' and new.outcome is not distinct from old.outcome) then
    return new;
  end if;
  select ro.name as round_name, ro.event_id, e.title as event_title, reg.user_id
    into r
    from public.rounds ro
    join public.events e on e.id = ro.event_id
    join public.registrations reg on reg.id = new.registration_id
   where ro.id = new.round_id;
  perform public.notify(
    r.user_id,
    'round_result',
    'Results are out for ' || r.round_name || ' · ' || r.event_title,
    case new.outcome when 'advanced' then 'You’re through to the next round.' else 'Thanks for taking part in this round.' end,
    '/events/' || r.event_id::text || '/workspace'
  );
  return new;
end $$;

create trigger round_outcomes_notify after insert or update of outcome on public.round_outcomes
  for each row execute function public.notify_round_outcome();

create or replace function public.notify_certificate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ev_title text;
begin
  select title into ev_title from public.events where id = new.event_id;
  perform public.notify(new.user_id, 'certificate_issued', 'New certificate: ' || ev_title, new.title, '/certificates');
  return new;
end $$;

create trigger certificates_notify after insert on public.certificates
  for each row execute function public.notify_certificate();

-- Round reminders: sent once per round per kind.
create table public.round_reminders_sent (
  round_id uuid not null references public.rounds (id) on delete cascade,
  kind text not null check (kind in ('opened', 'due_24h')),
  sent_at timestamptz not null default now(),
  primary key (round_id, kind)
);
alter table public.round_reminders_sent enable row level security;

create or replace function public.send_round_reminders(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = '' as $$
declare
  rnd record;
  sent int := 0;
begin
  -- Rounds that have opened
  for rnd in
    select ro.id, ro.name, ro.event_id, ro.ends_at, e.title
      from public.rounds ro join public.events e on e.id = ro.event_id
     where ro.starts_at is not null and ro.starts_at <= p_now
       and (ro.ends_at is null or ro.ends_at > p_now)
       and e.status in ('published', 'registration_closed', 'in_progress')
       and not exists (select 1 from public.round_reminders_sent s where s.round_id = ro.id and s.kind = 'opened')
  loop
    insert into public.notifications (user_id, type, title, body, link)
    select reg.user_id, 'round_opened', rnd.name || ' is open · ' || rnd.title,
           'Open it from your event workspace.',
           '/events/' || rnd.event_id::text || '/workspace'
      from public.registrations reg
     where reg.event_id = rnd.event_id and reg.status = 'approved'
       and not exists (
         select 1 from public.round_outcomes o
         where o.registration_id = reg.id and o.outcome = 'eliminated'
       );
    insert into public.round_reminders_sent (round_id, kind) values (rnd.id, 'opened');
    sent := sent + 1;
  end loop;

  -- Deadlines within 24 hours
  for rnd in
    select ro.id, ro.name, ro.event_id, ro.ends_at, e.title
      from public.rounds ro join public.events e on e.id = ro.event_id
     where ro.ends_at is not null and ro.ends_at > p_now and ro.ends_at <= p_now + interval '24 hours'
       and e.status in ('published', 'registration_closed', 'in_progress')
       and not exists (select 1 from public.round_reminders_sent s where s.round_id = ro.id and s.kind = 'due_24h')
  loop
    insert into public.notifications (user_id, type, title, body, link)
    select reg.user_id, 'deadline_24h', rnd.name || ' is due within 24 hours', rnd.title,
           '/events/' || rnd.event_id::text || '/workspace'
      from public.registrations reg
     where reg.event_id = rnd.event_id and reg.status = 'approved'
       and not exists (select 1 from public.submissions s where s.round_id = rnd.id and s.registration_id = reg.id)
       and not exists (
         select 1 from public.round_outcomes o where o.registration_id = reg.id and o.outcome = 'eliminated'
       );
    insert into public.round_reminders_sent (round_id, kind) values (rnd.id, 'due_24h');
    sent := sent + 1;
  end loop;
  return sent;
end $$;

revoke execute on function public.send_round_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function public.notify_registration_status() from public, anon, authenticated;
revoke execute on function public.notify_round_outcome() from public, anon, authenticated;
revoke execute on function public.notify_certificate() from public, anon, authenticated;

-- Schedule reminders every 15 minutes where pg_cron is available (it is on Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('orin-round-reminders', '*/15 * * * *', 'select public.send_round_reminders()');
  end if;
end $$;

-- Public certificate verification: anyone with the code sees who earned it, for what.
create or replace function public.verify_certificate(p_code text)
returns table (title text, kind public.certificate_kind, recipient text, event_title text, college text, issued_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.title, c.kind, p.full_name, e.title, col.name, c.issued_at
    from public.certificates c
    join public.profiles p on p.id = c.user_id
    join public.events e on e.id = c.event_id
    join public.colleges col on col.id = e.college_id
   where c.verification_code = upper(trim(p_code))
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- Portfolio: completed events a person took part in, visible to signed-in users.
create or replace function public.portfolio(p_user uuid)
returns table (event_id uuid, event_title text, college text, starts_at timestamptz, certificate_kinds public.certificate_kind[])
language sql stable security definer set search_path = '' as $$
  select e.id, e.title, col.name, e.starts_at,
         coalesce(array_agg(c.kind) filter (where c.kind is not null), '{}')
    from public.registrations r
    join public.events e on e.id = r.event_id
    join public.colleges col on col.id = e.college_id
    left join public.certificates c on c.event_id = e.id and c.user_id = r.user_id
   where r.user_id = p_user and r.status = 'approved' and e.status in ('completed', 'archived')
     and auth.uid() is not null
   group by e.id, e.title, col.name, e.starts_at
   order by e.starts_at desc nulls last
$$;
revoke execute on function public.portfolio(uuid) from public, anon;
grant execute on function public.portfolio(uuid) to authenticated;
