-- Orin organizer tools: rounds builder, scoring rubric, check-in, co-organizers, duplication.

-- Each round can carry its own scoring rubric: [{ "name": "Innovation", "max": 10 }, ...]
alter table public.rounds add column rubric jsonb not null default '[]'::jsonb
  check (jsonb_typeof(rubric) = 'array');

-- Save the whole round list from the wizard in one go: update by id, insert new ones,
-- renumber positions, and delete removed rounds unless they already have submissions.
create or replace function public.save_rounds(p_event uuid, p_rounds jsonb)
returns setof public.rounds language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  idx int := 0;
  kept uuid[] := '{}';
  rid uuid;
begin
  if not public.is_event_organizer(p_event) then
    raise exception 'You cannot edit this event' using errcode = '42501';
  end if;
  if exists (select 1 from public.events where id = p_event and status in ('completed', 'archived')) then
    raise exception 'Rounds can’t change once an event is completed' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rounds) <> 'array' then
    raise exception 'Rounds must be a list' using errcode = '22023';
  end if;

  -- Park existing positions out of the way so renumbering never collides.
  update public.rounds set position = position + 100000 where event_id = p_event;

  for item in select * from jsonb_array_elements(p_rounds) loop
    idx := idx + 1;
    rid := nullif(item ->> 'id', '')::uuid;
    if rid is not null and exists (select 1 from public.rounds where id = rid and event_id = p_event) then
      update public.rounds set
        name = item ->> 'name',
        type = coalesce(nullif(item ->> 'type', ''), 'submission')::public.round_type,
        starts_at = nullif(item ->> 'starts_at', '')::timestamptz,
        ends_at = nullif(item ->> 'ends_at', '')::timestamptz,
        instructions = nullif(item ->> 'instructions', ''),
        cutoff = nullif(item ->> 'cutoff', '')::int,
        rubric = coalesce(item -> 'rubric', '[]'::jsonb),
        position = idx
      where id = rid;
    else
      insert into public.rounds (event_id, name, type, starts_at, ends_at, instructions, cutoff, rubric, position)
      values (
        p_event, item ->> 'name',
        coalesce(nullif(item ->> 'type', ''), 'submission')::public.round_type,
        nullif(item ->> 'starts_at', '')::timestamptz, nullif(item ->> 'ends_at', '')::timestamptz,
        nullif(item ->> 'instructions', ''), nullif(item ->> 'cutoff', '')::int,
        coalesce(item -> 'rubric', '[]'::jsonb), idx
      ) returning id into rid;
    end if;
    kept := kept || rid;
  end loop;

  if exists (
    select 1 from public.rounds r join public.submissions s on s.round_id = r.id
    where r.event_id = p_event and r.id <> all (kept)
  ) then
    raise exception 'A round you removed already has submissions. Keep it, or clear its submissions first.'
      using errcode = '22023';
  end if;
  delete from public.rounds where event_id = p_event and id <> all (kept);

  return query select * from public.rounds where event_id = p_event order by position;
end $$;

-- Organizer scans a check-in QR (orin:checkin:<registration id>).
create or replace function public.check_in(p_registration uuid)
returns table (registration_id uuid, full_name text, team_name text, already boolean, checked_in_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  reg public.registrations;
  was_checked boolean;
begin
  select * into reg from public.registrations where id = p_registration for update;
  if not found then
    raise exception 'That pass isn’t valid' using errcode = 'P0002';
  end if;
  if not public.is_event_organizer(reg.event_id) then
    raise exception 'This pass is for an event you don’t organize' using errcode = '42501';
  end if;
  if reg.status <> 'approved' then
    raise exception 'This registration is %, not approved', reg.status using errcode = '22023';
  end if;
  was_checked := reg.checked_in_at is not null;
  if not was_checked then
    update public.registrations set checked_in_at = now() where id = reg.id returning * into reg;
  end if;
  return query
    select reg.id, p.full_name, t.name, was_checked, reg.checked_in_at
      from public.profiles p left join public.teams t on t.id = reg.team_id
     where p.id = reg.user_id;
end $$;

-- Event owner adds a co-organizer by email. Co-organizers manage only this event.
create or replace function public.add_co_organizer(p_event uuid, p_email text)
returns table (user_id uuid, full_name text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  ev_title text;
begin
  if not public.is_event_owner(p_event) then
    raise exception 'Only the event owner can add co-organizers' using errcode = '42501';
  end if;
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if uid is null then
    raise exception 'No Orin account uses that email. Ask them to sign up first.' using errcode = 'P0002';
  end if;
  insert into public.event_organizers (event_id, user_id, is_owner) values (p_event, uid, false)
  on conflict on constraint event_organizers_pkey do nothing;
  select title into ev_title from public.events where id = p_event;
  perform public.notify(uid, 'co_organizer_added', 'You can now help run ' || ev_title, null,
                        '/organizer/events/' || p_event::text);
  perform public.log_action('event.co_organizer.add', 'event', p_event::text,
                            (select college_id from public.events where id = p_event),
                            jsonb_build_object('user_id', uid));
  return query select p.id, p.full_name from public.profiles p where p.id = uid;
end $$;

-- Copy an event's structure into a new draft. Dates are cleared.
create or replace function public.duplicate_event(p_event uuid)
returns public.events language plpgsql security definer set search_path = '' as $$
declare
  src public.events;
  copy public.events;
begin
  if not public.is_event_organizer(p_event) then
    raise exception 'You cannot copy this event' using errcode = '42501';
  end if;
  select * into src from public.events where id = p_event;
  insert into public.events (
    college_id, created_by, title, summary, category, mode, venue, banner_url,
    team_min, team_max, capacity, status, about_text, theme_tracks, details, gallery, contacts, rewards, about_host
  ) values (
    src.college_id, auth.uid(), left('Copy of ' || src.title, 160), src.summary, src.category, src.mode, src.venue,
    src.banner_url, src.team_min, src.team_max, src.capacity, 'draft', src.about_text, src.theme_tracks,
    src.details, src.gallery, src.contacts, src.rewards, src.about_host
  ) returning * into copy;
  insert into public.rounds (event_id, name, type, instructions, cutoff, rubric, position)
  select copy.id, name, type, instructions, cutoff, rubric, position from public.rounds where event_id = p_event;
  return copy;
end $$;

-- Organizers set round outcomes in bulk (advance / eliminate) after shortlisting.
create or replace function public.set_round_outcomes(p_round uuid, p_advanced uuid[], p_eliminated uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare
  ev uuid;
  n int;
begin
  select event_id into ev from public.rounds where id = p_round;
  if ev is null or not public.is_event_organizer(ev) then
    raise exception 'You cannot judge this round' using errcode = '42501';
  end if;
  insert into public.round_outcomes (round_id, registration_id, outcome, decided_by, decided_at)
  select p_round, r.id, 'advanced', auth.uid(), now()
    from public.registrations r where r.id = any (p_advanced) and r.event_id = ev
  on conflict (round_id, registration_id) do update
    set outcome = excluded.outcome, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  insert into public.round_outcomes (round_id, registration_id, outcome, decided_by, decided_at)
  select p_round, r.id, 'eliminated', auth.uid(), now()
    from public.registrations r where r.id = any (p_eliminated) and r.event_id = ev
  on conflict (round_id, registration_id) do update
    set outcome = excluded.outcome, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  get diagnostics n = row_count;
  perform public.log_action('round.outcomes', 'round', p_round::text,
                            (select college_id from public.events where id = ev),
                            jsonb_build_object('advanced', coalesce(array_length(p_advanced, 1), 0),
                                               'eliminated', coalesce(array_length(p_eliminated, 1), 0)));
  return coalesce(array_length(p_advanced, 1), 0) + coalesce(array_length(p_eliminated, 1), 0);
end $$;

-- Organizers and judges need names of the people they're reviewing. Profiles are already readable
-- by signed-in users; registrations' emails are not exposed anywhere.

revoke execute on function public.save_rounds(uuid, jsonb) from public, anon;
revoke execute on function public.check_in(uuid) from public, anon;
revoke execute on function public.add_co_organizer(uuid, text) from public, anon;
revoke execute on function public.duplicate_event(uuid) from public, anon;
revoke execute on function public.set_round_outcomes(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.save_rounds(uuid, jsonb) to authenticated;
grant execute on function public.check_in(uuid) to authenticated;
grant execute on function public.add_co_organizer(uuid, text) to authenticated;
grant execute on function public.duplicate_event(uuid) to authenticated;
grant execute on function public.set_round_outcomes(uuid, uuid[], uuid[]) to authenticated;
