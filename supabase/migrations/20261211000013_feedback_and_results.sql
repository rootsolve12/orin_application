-- Evaluation feedback and results (atlas STU-45W, STU-46W).
-- Scores are written by organizers and judges and stay private to them. These
-- functions show a participant only what they are meant to see: their own
-- scores for rounds whose outcome has been decided, with judges anonymised,
-- and the public leaderboard once the event is completed.

-- Feedback for one registration, one entry per decided round.
create or replace function public.my_feedback(p_registration uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select r.id round_id, r.name, r.position, r.rubric, o.outcome, s.id sub
      from public.round_outcomes o
      join public.rounds r on r.id = o.round_id
      join public.submissions s on s.round_id = r.id and s.registration_id = o.registration_id
     where o.registration_id = p_registration and o.outcome <> 'pending'
       and public.owns_registration(p_registration)
  ),
  avgs as (
    select s.round_id, s.id sub, avg(sc.total) avg_total
      from public.submissions s join public.scores sc on sc.submission_id = s.id
     where s.round_id in (select round_id from mine)
     group by s.round_id, s.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_id', m.round_id,
    'round_name', m.name,
    'position', m.position,
    'outcome', m.outcome,
    'average', (select round(a.avg_total, 1) from avgs a where a.sub = m.sub),
    'max', nullif((select coalesce(sum((c ->> 'max')::numeric), 0) from jsonb_array_elements(m.rubric) c), 0),
    'judges', (select count(*) from public.scores sc where sc.submission_id = m.sub),
    'rank', (select 1 + count(*) from avgs a where a.round_id = m.round_id
               and a.avg_total > (select a2.avg_total from avgs a2 where a2.sub = m.sub)),
    'of', (select count(*) from avgs a where a.round_id = m.round_id),
    'criteria', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c ->> 'name', 'max', (c ->> 'max')::numeric,
        'average', (select round(avg((sc.criteria ->> (c ->> 'name'))::numeric), 1)
                      from public.scores sc
                     where sc.submission_id = m.sub and (sc.criteria ->> (c ->> 'name')) ~ '^[0-9]+(\.[0-9]+)?$')))
      from jsonb_array_elements(m.rubric) c), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object('label', 'Evaluator ' || chr(64 + n::int), 'comment', cm.comment) order by n)
        from (select sc.comment, row_number() over (order by sc.created_at) n
                from public.scores sc where sc.submission_id = m.sub) cm
       where cm.comment is not null and btrim(cm.comment) <> ''), '[]'::jsonb)
  ) order by m.position), '[]'::jsonb)
  from mine m
$$;
grant execute on function public.my_feedback(uuid) to authenticated;

-- Final leaderboard of a completed event. An entrant is a team, or a person who
-- took part alone. Its total adds up the average judge score of every round.
create or replace function public.event_leaderboard(p_event uuid)
returns table (rank bigint, entrant text, label text, total numeric, round_scores jsonb, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  with ev as (
    select id from public.events
     where id = p_event and status in ('completed', 'archived') and public.can_view_event(id)
  ),
  per_round as (
    select coalesce(reg.team_id::text, reg.id::text) entrant,
           r.id round_id, r.name round_name, r.position,
           max(a.avg_total) avg_total
      from ev
      join public.rounds r on r.event_id = ev.id
      join public.submissions s on s.round_id = r.id
      join public.registrations reg on reg.id = s.registration_id and reg.status = 'approved'
      join lateral (select avg(sc.total) avg_total from public.scores sc where sc.submission_id = s.id) a on a.avg_total is not null
     group by 1, r.id, r.name, r.position
  ),
  totals as (
    select entrant, sum(avg_total) total,
           jsonb_object_agg(round_name, round(avg_total, 1) order by position) round_scores
      from per_round group by entrant
  )
  select rank() over (order by t.total desc), t.entrant,
         coalesce((select tm.name from public.teams tm where tm.id::text = t.entrant),
                  (select p.full_name from public.registrations rg join public.profiles p on p.id = rg.user_id where rg.id::text = t.entrant), 'Participant'),
         round(t.total, 1), t.round_scores,
         exists (select 1 from public.registrations mine
                  where mine.event_id = p_event and mine.user_id = auth.uid()
                    and coalesce(mine.team_id::text, mine.id::text) = t.entrant)
    from totals t
   order by 1, 3
$$;
grant execute on function public.event_leaderboard(uuid) to anon, authenticated;
