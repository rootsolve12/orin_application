-- Orin participation: registering solo or as a team, withdrawing, and public event stats.

-- Count of active registrations per event, readable by anyone who can see the event.
create or replace function public.event_registration_counts(p_events uuid[])
returns table (event_id uuid, registrations bigint)
language sql stable security definer set search_path = '' as $$
  select r.event_id, count(*)
  from public.registrations r
  where r.event_id = any (p_events)
    and r.status in ('pending', 'approved', 'waitlisted')
    and public.can_view_event(r.event_id)
  group by r.event_id
$$;

create or replace function public.assert_registration_open(p_event uuid)
returns public.events language plpgsql stable security definer set search_path = '' as $$
declare
  ev public.events;
begin
  select * into ev from public.events where id = p_event;
  if not found or not public.can_view_event(p_event) then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if ev.status <> 'published'
     or (ev.registration_opens_at is not null and ev.registration_opens_at > now())
     or (ev.registration_closes_at is not null and ev.registration_closes_at <= now()) then
    raise exception 'Registration is not open for this event' using errcode = '22023';
  end if;
  return ev;
end $$;

-- Waitlist once the capacity (counted in people) is reached.
create or replace function public.next_registration_status(ev public.events)
returns public.registration_status language sql stable security definer set search_path = '' as $$
  select case
    when ev.capacity is not null and (
      select count(*) from public.registrations
      where event_id = ev.id and status in ('pending', 'approved')
    ) >= ev.capacity then 'waitlisted'::public.registration_status
    else 'pending'::public.registration_status
  end
$$;

-- Register alone. Only for events whose minimum team size is 1.
create or replace function public.register_solo(p_event uuid, p_answers jsonb default '{}'::jsonb)
returns public.registrations language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  reg public.registrations;
begin
  if auth.uid() is null then
    raise exception 'Sign in to register' using errcode = '42501';
  end if;
  ev := public.assert_registration_open(p_event);
  if ev.team_min > 1 then
    raise exception 'This event needs a team of at least %', ev.team_min using errcode = '22023';
  end if;
  insert into public.registrations (event_id, user_id, status, answers)
  values (p_event, auth.uid(), public.next_registration_status(ev), coalesce(p_answers, '{}'::jsonb))
  on conflict (event_id, user_id) do update
    set status = excluded.status, answers = excluded.answers, team_id = null
    where public.registrations.status = 'withdrawn'
  returning * into reg;
  if reg.id is null then
    raise exception 'You are already registered for this event' using errcode = '23505';
  end if;
  return reg;
end $$;

-- Create a team (you become its leader) and register.
create or replace function public.register_new_team(p_event uuid, p_team_name text, p_answers jsonb default '{}'::jsonb)
returns public.registrations language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  t public.teams;
  reg public.registrations;
begin
  if auth.uid() is null then
    raise exception 'Sign in to register' using errcode = '42501';
  end if;
  ev := public.assert_registration_open(p_event);
  if ev.team_max < 2 then
    raise exception 'This event is for individuals only' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.registrations
    where event_id = p_event and user_id = auth.uid() and status <> 'withdrawn'
  ) then
    raise exception 'You are already registered for this event' using errcode = '23505';
  end if;
  insert into public.teams (event_id, name, leader_id)
  values (p_event, trim(p_team_name), auth.uid())
  returning * into t;
  insert into public.team_members (team_id, user_id) values (t.id, auth.uid());
  insert into public.registrations (event_id, user_id, team_id, status, answers)
  values (p_event, auth.uid(), t.id, public.next_registration_status(ev), coalesce(p_answers, '{}'::jsonb))
  on conflict (event_id, user_id) do update
    set status = excluded.status, team_id = excluded.team_id, answers = excluded.answers
  returning * into reg;
  return reg;
end $$;

-- Join a team with its code and register.
create or replace function public.register_join_team(p_join_code text, p_answers jsonb default '{}'::jsonb)
returns public.registrations language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  t public.teams;
  reg public.registrations;
  members int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to register' using errcode = '42501';
  end if;
  select * into t from public.teams where join_code = upper(trim(p_join_code)) for update;
  if not found then
    raise exception 'No team has that code' using errcode = 'P0002';
  end if;
  ev := public.assert_registration_open(t.event_id);
  if exists (
    select 1 from public.registrations
    where event_id = t.event_id and user_id = auth.uid() and status <> 'withdrawn'
  ) then
    raise exception 'You are already registered for this event' using errcode = '23505';
  end if;
  select count(*) into members from public.team_members where team_id = t.id;
  if members >= ev.team_max then
    raise exception 'This team is full' using errcode = '22023';
  end if;
  insert into public.team_members (team_id, user_id) values (t.id, auth.uid());
  insert into public.registrations (event_id, user_id, team_id, status, answers)
  values (t.event_id, auth.uid(), t.id, public.next_registration_status(ev), coalesce(p_answers, '{}'::jsonb))
  on conflict (event_id, user_id) do update
    set status = excluded.status, team_id = excluded.team_id, answers = excluded.answers
  returning * into reg;
  perform public.notify(t.leader_id, 'team_joined', 'Someone joined ' || t.name, null,
                        '/events/' || t.event_id::text || '/workspace');
  return reg;
end $$;

-- Withdraw your own registration (and leave your team).
create or replace function public.withdraw_registration(p_event uuid)
returns public.registrations language plpgsql security definer set search_path = '' as $$
declare
  reg public.registrations;
begin
  select * into reg from public.registrations
   where event_id = p_event and user_id = auth.uid() for update;
  if not found or reg.status = 'withdrawn' then
    raise exception 'You are not registered for this event' using errcode = 'P0002';
  end if;
  if reg.team_id is not null then
    delete from public.team_members where team_id = reg.team_id and user_id = auth.uid();
  end if;
  update public.registrations set status = 'withdrawn', team_id = null, checked_in_at = null
   where id = reg.id returning * into reg;
  return reg;
end $$;

-- Registration happens only through the functions above (capacity, teams, windows).
drop policy registrations_create on public.registrations;

-- Team members can see each other's profiles already (profiles are readable when signed in);
-- let teammates see the team's registrations so the workspace can show member status.
create policy registrations_teammates on public.registrations for select to authenticated
  using (team_id is not null and public.is_team_member(team_id));

revoke execute on function public.assert_registration_open(uuid) from public, anon, authenticated;
revoke execute on function public.next_registration_status(public.events) from public, anon, authenticated;
revoke execute on function public.register_solo(uuid, jsonb) from public, anon;
revoke execute on function public.register_new_team(uuid, text, jsonb) from public, anon;
revoke execute on function public.register_join_team(text, jsonb) from public, anon;
revoke execute on function public.withdraw_registration(uuid) from public, anon;
grant execute on function public.register_solo(uuid, jsonb) to authenticated;
grant execute on function public.register_new_team(uuid, text, jsonb) to authenticated;
grant execute on function public.register_join_team(text, jsonb) to authenticated;
grant execute on function public.withdraw_registration(uuid) to authenticated;
grant execute on function public.event_registration_counts(uuid[]) to anon, authenticated;
