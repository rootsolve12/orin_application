-- Evaluators: event-scoped judges. Invited by an organizer, they see submissions blind
-- (an entrant label, never a name), save drafts, declare conflicts of interest, and submit
-- one validated final evaluation per submission. They never see other judges' scores.

create table public.event_judges (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'accepted', 'declined')),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_judges_user_idx on public.event_judges (user_id);

create table public.judge_conflicts (
  submission_id uuid not null references public.submissions (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  created_at timestamptz not null default now(),
  primary key (submission_id, judge_id)
);

create table public.score_drafts (
  submission_id uuid not null references public.submissions (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  criteria jsonb not null default '{}'::jsonb,
  comment text check (char_length(comment) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (submission_id, judge_id)
);

create or replace function public.is_event_judge(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_judges where event_id = p_event and user_id = auth.uid() and status = 'accepted');
$$;

alter table public.event_judges enable row level security;
alter table public.judge_conflicts enable row level security;
alter table public.score_drafts enable row level security;

create policy event_judges_read on public.event_judges for select to authenticated
  using (user_id = auth.uid() or public.can_oversee_event(event_id));
create policy event_judges_remove on public.event_judges for delete to authenticated
  using (public.is_event_organizer(event_id));
-- Inserts and responses go through the RPCs below.

create policy judge_conflicts_read on public.judge_conflicts for select to authenticated
  using (judge_id = auth.uid() or public.can_oversee_event(public.submission_event_id(submission_id)));
create policy score_drafts_own on public.score_drafts for all to authenticated
  using (judge_id = auth.uid() and public.is_event_judge(public.submission_event_id(submission_id)))
  with check (judge_id = auth.uid() and public.is_event_judge(public.submission_event_id(submission_id)));

-- Judges read the submissions and project files of events they judge, and their own scores.
drop policy submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
  using (public.owns_registration(registration_id)
         or public.can_oversee_event(public.round_event_id(round_id))
         or public.is_event_judge(public.round_event_id(round_id)));
drop policy scores_read on public.scores;
create policy scores_read on public.scores for select to authenticated
  using (public.can_oversee_event(public.submission_event_id(submission_id)) or judge_id = auth.uid());

create or replace function public.can_read_project_folder(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
     where p.id::text = p_folder
       and (public.can_access_project(p.id)
            or (p.event_id is not null and (public.can_oversee_event(p.event_id) or public.is_event_judge(p.event_id))))
  )
$$;

create or replace function public.invite_judge(p_event uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  v_title text;
begin
  if not public.is_event_organizer(p_event) then raise exception 'You cannot edit this event' using errcode = '42501'; end if;
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if uid is null then raise exception 'No Orin account uses that email. Ask them to sign up first.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.registrations where event_id = p_event and user_id = uid and status in ('approved', 'pending', 'waitlisted')) then
    raise exception 'That person is registered as a participant in this event' using errcode = '22023';
  end if;
  insert into public.event_judges (event_id, user_id, invited_by) values (p_event, uid, auth.uid())
  on conflict (event_id, user_id) do update set status = 'invited' where public.event_judges.status = 'declined';
  select title into v_title from public.events where id = p_event;
  perform public.notify(uid, 'judge_invited', 'You are invited to evaluate ' || v_title, null, '/evaluate');
end $$;

create or replace function public.respond_judge_invite(p_event uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.event_judges set status = case when p_accept then 'accepted' else 'declined' end
   where event_id = p_event and user_id = auth.uid() and status = 'invited';
  if not found then raise exception 'No pending invitation' using errcode = 'P0002'; end if;
end $$;

-- The queue: blind entries with my progress on each.
create or replace function public.judge_queue(p_event uuid)
returns table (submission_id uuid, round_id uuid, round_name text, label text, submitted_at timestamptz, status text, my_total numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_event_judge(p_event) then raise exception 'You are not an evaluator for this event' using errcode = '42501'; end if;
  return query
    select s.id, r.id, r.name,
           'Entry ' || upper(substr(md5(s.id::text), 1, 4)),
           s.updated_at,
           case when c.judge_id is not null then 'conflict'
                when sc.id is not null then 'done'
                when d.judge_id is not null then 'draft'
                else 'todo' end,
           sc.total
      from public.submissions s
      join public.rounds r on r.id = s.round_id and r.event_id = p_event and r.type <> 'quiz'
      left join public.scores sc on sc.submission_id = s.id and sc.judge_id = auth.uid()
      left join public.score_drafts d on d.submission_id = s.id and d.judge_id = auth.uid()
      left join public.judge_conflicts c on c.submission_id = s.id and c.judge_id = auth.uid()
     order by r.position, s.updated_at;
end $$;

create or replace function public.declare_conflict(p_submission uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_event_judge(public.submission_event_id(p_submission)) then raise exception 'Not an evaluator for this event' using errcode = '42501'; end if;
  if exists (select 1 from public.scores where submission_id = p_submission and judge_id = auth.uid()) then
    raise exception 'You already submitted an evaluation for this entry' using errcode = '22023';
  end if;
  insert into public.judge_conflicts (submission_id, judge_id, reason) values (p_submission, auth.uid(), p_reason)
  on conflict (submission_id, judge_id) do update set reason = excluded.reason;
  delete from public.score_drafts where submission_id = p_submission and judge_id = auth.uid();
end $$;

create or replace function public.submit_evaluation(p_submission uuid, p_criteria jsonb, p_comment text default null)
returns public.scores language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid := public.submission_event_id(p_submission);
  v_rubric jsonb;
  v_round public.rounds;
  c jsonb;
  v numeric;
  v_total numeric := 0;
  v_row public.scores;
begin
  if not (public.is_event_judge(v_event) or public.is_event_organizer(v_event)) then
    raise exception 'You cannot evaluate this entry' using errcode = '42501';
  end if;
  if exists (select 1 from public.judge_conflicts where submission_id = p_submission and judge_id = auth.uid()) then
    raise exception 'You declared a conflict of interest for this entry' using errcode = '22023';
  end if;
  select r.* into v_round from public.submissions s join public.rounds r on r.id = s.round_id where s.id = p_submission;
  if exists (select 1 from public.round_outcomes where round_id = v_round.id and outcome <> 'pending') then
    raise exception 'Results for this round are already published' using errcode = '22023';
  end if;
  v_rubric := case when jsonb_array_length(v_round.rubric) > 0 then v_round.rubric
                   else '[{"name":"Innovation","max":10},{"name":"Technical depth","max":10},{"name":"Impact","max":10},{"name":"Design and usability","max":10},{"name":"Presentation","max":10},{"name":"Feasibility","max":10}]'::jsonb end;
  for c in select * from jsonb_array_elements(v_rubric) loop
    if not (p_criteria ? (c ->> 'name')) then raise exception 'Score every criterion: %', c ->> 'name' using errcode = '22023'; end if;
    v := (p_criteria ->> (c ->> 'name'))::numeric;
    if v < 0 or v > (c ->> 'max')::numeric then raise exception '% must be between 0 and %', c ->> 'name', c ->> 'max' using errcode = '22023'; end if;
    v_total := v_total + v;
  end loop;
  insert into public.scores (submission_id, judge_id, criteria, total, comment)
  values (p_submission, auth.uid(), p_criteria, v_total, nullif(btrim(p_comment), ''))
  on conflict (submission_id, judge_id) do update
    set criteria = excluded.criteria, total = excluded.total, comment = excluded.comment
  returning * into v_row;
  delete from public.score_drafts where submission_id = p_submission and judge_id = auth.uid();
  return v_row;
end $$;

grant execute on function public.invite_judge(uuid, text), public.respond_judge_invite(uuid, boolean),
  public.judge_queue(uuid), public.declare_conflict(uuid, text), public.submit_evaluation(uuid, jsonb, text) to authenticated;
revoke execute on function public.invite_judge(uuid, text), public.respond_judge_invite(uuid, boolean),
  public.judge_queue(uuid), public.declare_conflict(uuid, text), public.submit_evaluation(uuid, jsonb, text) from anon, public;
