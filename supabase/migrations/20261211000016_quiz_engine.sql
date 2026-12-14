-- Timed multiple-choice assessments for quiz rounds. Answers are graded in the database;
-- the correct choice never leaves the server before submission.

alter table public.rounds add column quiz_minutes int check (quiz_minutes is null or quiz_minutes between 1 and 600);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  position int not null,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 2000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 8),
  correct_index int not null check (correct_index >= 0),
  marks int not null default 1 check (marks between 1 and 100),
  unique (round_id, position),
  check (correct_index < jsonb_array_length(options))
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  started_at timestamptz not null default now(),
  deadline timestamptz,
  answers jsonb not null default '{}'::jsonb,
  flagged jsonb not null default '[]'::jsonb,
  submitted_at timestamptz,
  score int,
  max_score int,
  unique (round_id, registration_id)
);

alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;

create policy quiz_questions_organizer on public.quiz_questions for all to authenticated
  using (public.is_event_organizer(public.round_event_id(round_id)))
  with check (public.is_event_organizer(public.round_event_id(round_id)));

create policy quiz_attempts_read on public.quiz_attempts for select to authenticated
  using (
    exists (select 1 from public.registrations r where r.id = registration_id and r.user_id = auth.uid())
    or public.is_event_organizer(public.round_event_id(round_id))
  );

create or replace function public.quiz_payload(p_attempt public.quiz_attempts)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', p_attempt.id, 'round_id', p_attempt.round_id, 'started_at', p_attempt.started_at,
      'deadline', p_attempt.deadline, 'answers', p_attempt.answers, 'flagged', p_attempt.flagged,
      'submitted_at', p_attempt.submitted_at, 'score', p_attempt.score, 'max_score', p_attempt.max_score),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'position', q.position, 'prompt', q.prompt, 'options', q.options, 'marks', q.marks) order by q.position)
      from public.quiz_questions q where q.round_id = p_attempt.round_id), '[]'::jsonb));
$$;

create or replace function public.quiz_start(p_round uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_round public.rounds;
  v_reg public.registrations;
  v_attempt public.quiz_attempts;
begin
  select * into v_round from public.rounds where id = p_round and type = 'quiz';
  if not found then raise exception 'Not a quiz round' using errcode = 'P0002'; end if;
  select * into v_reg from public.registrations where event_id = v_round.event_id and user_id = auth.uid() and status = 'approved';
  if not found then raise exception 'You are not approved for this event' using errcode = '42501'; end if;
  select * into v_attempt from public.quiz_attempts where round_id = p_round and registration_id = v_reg.id;
  if not found then
    if v_round.starts_at is not null and v_round.starts_at > now() then raise exception 'This quiz has not opened yet'; end if;
    if v_round.ends_at is not null and v_round.ends_at < now() then raise exception 'This quiz has closed'; end if;
    if not exists (select 1 from public.quiz_questions where round_id = p_round) then raise exception 'This quiz has no questions yet'; end if;
    insert into public.quiz_attempts (round_id, registration_id, deadline)
    values (p_round, v_reg.id,
      least(
        case when v_round.quiz_minutes is null then null else now() + make_interval(mins => v_round.quiz_minutes) end,
        v_round.ends_at))
    returning * into v_attempt;
  end if;
  return public.quiz_payload(v_attempt);
end $$;

create or replace function public.quiz_save(p_attempt uuid, p_question uuid, p_choice int, p_flag boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.quiz_attempts;
  v_opts int;
begin
  select a.* into v_attempt from public.quiz_attempts a
    join public.registrations r on r.id = a.registration_id
   where a.id = p_attempt and r.user_id = auth.uid();
  if not found then raise exception 'Attempt not found' using errcode = '42501'; end if;
  if v_attempt.submitted_at is not null then raise exception 'Already submitted'; end if;
  if v_attempt.deadline is not null and v_attempt.deadline < now() then raise exception 'Time is up'; end if;
  select jsonb_array_length(options) into v_opts from public.quiz_questions where id = p_question and round_id = v_attempt.round_id;
  if v_opts is null then raise exception 'Unknown question'; end if;
  if p_choice is not null and (p_choice < 0 or p_choice >= v_opts) then raise exception 'Invalid choice'; end if;
  update public.quiz_attempts set
    answers = case when p_choice is null then answers - p_question::text else answers || jsonb_build_object(p_question::text, p_choice) end,
    flagged = case when p_flag then (case when flagged ? p_question::text then flagged else flagged || to_jsonb(p_question::text) end)
                   else coalesce((select jsonb_agg(x) from jsonb_array_elements(flagged) x where x <> to_jsonb(p_question::text)), '[]'::jsonb) end
   where id = p_attempt;
end $$;

create or replace function public.quiz_submit(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.quiz_attempts;
begin
  select a.* into v_attempt from public.quiz_attempts a
    join public.registrations r on r.id = a.registration_id
   where a.id = p_attempt and r.user_id = auth.uid() for update of a;
  if not found then raise exception 'Attempt not found' using errcode = '42501'; end if;
  if v_attempt.submitted_at is null then
    update public.quiz_attempts a set
      submitted_at = now(),
      max_score = (select coalesce(sum(marks), 0) from public.quiz_questions where round_id = a.round_id),
      score = (select coalesce(sum(q.marks), 0) from public.quiz_questions q
                where q.round_id = a.round_id and (a.answers ->> q.id::text) = q.correct_index::text)
     where a.id = p_attempt returning * into v_attempt;
  end if;
  return public.quiz_payload(v_attempt);
end $$;

grant execute on function public.quiz_start(uuid), public.quiz_save(uuid, uuid, int, boolean), public.quiz_submit(uuid) to authenticated;
revoke execute on function public.quiz_payload(public.quiz_attempts) from public, anon, authenticated;
