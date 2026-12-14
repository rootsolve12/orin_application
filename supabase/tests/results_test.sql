-- Feedback is private and anonymous; the leaderboard waits for the event to finish.
\set ON_ERROR_STOP 1

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

reset role;
insert into public.colleges (id, name, slug) values ('a0000000-0000-0000-0000-000000000001', 'Result College', 'result-college');
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a1', 'org@r.test'),
  ('a0000000-0000-0000-0000-0000000000a2', 'judge2@r.test'),
  ('a0000000-0000-0000-0000-0000000000b1', 'meera@r.test'),
  ('a0000000-0000-0000-0000-0000000000b2', 'aarav@r.test'),
  ('a0000000-0000-0000-0000-0000000000b3', 'kabir@r.test');
insert into public.events (id, college_id, created_by, title, status, team_min, team_max) values
  ('a0000000-0000-0000-0000-0000000000e1', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-0000000000a1', 'Result Hack', 'in_progress', 1, 4);
insert into public.rounds (id, event_id, name, position, rubric) values
  ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-0000000000e1', 'Idea', 1,
   '[{"name":"Innovation","max":10},{"name":"Execution","max":10}]');
insert into public.teams (id, event_id, name, leader_id) values
  ('a0000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-0000000000e1', 'Byte Me', 'a0000000-0000-0000-0000-0000000000b1');
insert into public.registrations (id, event_id, user_id, team_id, status) values
  ('a0000000-0000-0000-0000-000000000c01', 'a0000000-0000-0000-0000-0000000000e1', 'a0000000-0000-0000-0000-0000000000b1', 'a0000000-0000-0000-0000-0000000000d1', 'approved'),
  ('a0000000-0000-0000-0000-000000000c02', 'a0000000-0000-0000-0000-0000000000e1', 'a0000000-0000-0000-0000-0000000000b2', null, 'approved'),
  ('a0000000-0000-0000-0000-000000000c03', 'a0000000-0000-0000-0000-0000000000e1', 'a0000000-0000-0000-0000-0000000000b3', null, 'approved');
insert into public.submissions (id, round_id, registration_id, content) values
  ('a0000000-0000-0000-0000-000000000501', 'a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000c01', 'FloodLine'),
  ('a0000000-0000-0000-0000-000000000502', 'a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000c02', 'Other');
insert into public.scores (submission_id, judge_id, criteria, total, comment) values
  ('a0000000-0000-0000-0000-000000000501', 'a0000000-0000-0000-0000-0000000000a1', '{"Innovation":8,"Execution":7}', 15, 'Strong problem'),
  ('a0000000-0000-0000-0000-000000000501', 'a0000000-0000-0000-0000-0000000000a2', '{"Innovation":9,"Execution":6}', 15, null),
  ('a0000000-0000-0000-0000-000000000502', 'a0000000-0000-0000-0000-0000000000a1', '{"Innovation":5,"Execution":5}', 10, 'Needs more');

-- Nothing is visible while the round's outcome is still pending
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000b1');
do $$ begin
  assert jsonb_array_length(public.my_feedback('a0000000-0000-0000-0000-000000000c01')) = 0, 'no feedback before the outcome is decided';
end $$;

reset role;
insert into public.round_outcomes (round_id, registration_id, outcome) values
  ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000c01', 'advanced');

select pg_temp.act_as('a0000000-0000-0000-0000-0000000000b1');
do $$ declare f jsonb := public.my_feedback('a0000000-0000-0000-0000-000000000c01');
begin
  assert jsonb_array_length(f) = 1, 'one decided round';
  assert (f->0->>'average')::numeric = 15.0, 'average of both judges';
  assert (f->0->>'max')::numeric = 20, 'max from the rubric';
  assert (f->0->>'rank')::int = 1 and (f->0->>'of')::int = 2, 'ranked first of two scored submissions';
  assert (f->0->'criteria'->0->>'average')::numeric = 8.5, 'criterion average';
  assert jsonb_array_length(f->0->'comments') = 1 and f->0->'comments'->0->>'label' = 'Evaluator A', 'judges are anonymous';
  assert position('0000000000a1' in f::text) = 0 and position('0000000000a2' in f::text) = 0, 'no judge ids leak';
end $$;

-- Somebody else's registration is not readable
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert jsonb_array_length(public.my_feedback('a0000000-0000-0000-0000-000000000c01')) = 0, 'cannot read another entrant''s feedback';
end $$;

-- Leaderboard waits for the event to finish
select pg_temp.act_as(null);
do $$ begin
  assert not exists (select 1 from public.event_leaderboard('a0000000-0000-0000-0000-0000000000e1')), 'no leaderboard while running';
end $$;
reset role;
update public.events set status = 'completed' where id = 'a0000000-0000-0000-0000-0000000000e1';
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000b1');
do $$ declare n int;
begin
  select count(*) into n from public.event_leaderboard('a0000000-0000-0000-0000-0000000000e1');
  assert n = 2, 'two scored entrants';
  assert (select label from public.event_leaderboard('a0000000-0000-0000-0000-0000000000e1') where rank = 1) = 'Byte Me', 'team name leads';
  assert (select is_mine from public.event_leaderboard('a0000000-0000-0000-0000-0000000000e1') where rank = 1), 'my entrant is flagged';
  assert not (select is_mine from public.event_leaderboard('a0000000-0000-0000-0000-0000000000e1') where rank = 2), 'others are not';
end $$;
\echo 'results_test passed'
