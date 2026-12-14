-- Quiz engine: students never see answers, grading is server-side, time limits hold.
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
insert into public.colleges (id, name, slug) values ('92000000-0000-0000-0000-000000000001', 'Quiz College', 'quiz-college');
insert into auth.users (id, email) values
  ('92000000-0000-0000-0000-0000000000a1', 'org@q.test'),
  ('92000000-0000-0000-0000-0000000000b1', 'st@q.test'),
  ('92000000-0000-0000-0000-0000000000c1', 'out@q.test');
insert into public.events (id, college_id, created_by, title, status) values
  ('92000000-0000-0000-0000-0000000000e1', '92000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-0000000000a1', 'Quiz Night', 'in_progress');
insert into public.rounds (id, event_id, name, type, position, quiz_minutes) values
  ('92000000-0000-0000-0000-0000000000f1', '92000000-0000-0000-0000-0000000000e1', 'Qualifier', 'quiz', 1, 30);
insert into public.quiz_questions (id, round_id, position, prompt, options, correct_index, marks) values
  ('92000000-0000-0000-0000-000000000a01', '92000000-0000-0000-0000-0000000000f1', 1, 'One?', '["a","b"]', 1, 4),
  ('92000000-0000-0000-0000-000000000a02', '92000000-0000-0000-0000-0000000000f1', 2, 'Two?', '["a","b","c"]', 2, 2);
insert into public.registrations (id, event_id, user_id, status) values
  ('92000000-0000-0000-0000-0000000000d1', '92000000-0000-0000-0000-0000000000e1', '92000000-0000-0000-0000-0000000000b1', 'approved');

select pg_temp.act_as('92000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$select public.quiz_start('92000000-0000-0000-0000-0000000000f1')$$, 'unregistered user starts');

select pg_temp.act_as('92000000-0000-0000-0000-0000000000b1');
do $$
declare p jsonb;
begin
  assert (select count(*) from public.quiz_questions) = 0, 'students cannot read questions table';
  p := public.quiz_start('92000000-0000-0000-0000-0000000000f1');
  assert jsonb_array_length(p -> 'questions') = 2, 'two questions';
  assert not (p::text like '%correct_index%'), 'answers not leaked';
  assert (p -> 'attempt' ->> 'deadline') is not null, 'deadline set';
  perform public.quiz_save((p -> 'attempt' ->> 'id')::uuid, '92000000-0000-0000-0000-000000000a01', 1, true);
  perform public.quiz_save((p -> 'attempt' ->> 'id')::uuid, '92000000-0000-0000-0000-000000000a02', 0, false);
  p := public.quiz_start('92000000-0000-0000-0000-0000000000f1');
  assert (p -> 'attempt' -> 'answers' ->> '92000000-0000-0000-0000-000000000a01') = '1', 'answer persisted';
  assert jsonb_array_length(p -> 'attempt' -> 'flagged') = 1, 'flag persisted';
  p := public.quiz_submit((p -> 'attempt' ->> 'id')::uuid);
  assert (p -> 'attempt' ->> 'score')::int = 4 and (p -> 'attempt' ->> 'max_score')::int = 6, 'graded 4 of 6';
  p := public.quiz_submit((p -> 'attempt' ->> 'id')::uuid);
  assert (p -> 'attempt' ->> 'score')::int = 4, 'resubmit keeps score';
end $$;
select pg_temp.expect_error($$select public.quiz_save((select id from public.quiz_attempts limit 1), '92000000-0000-0000-0000-000000000a02', 2, false)$$, 'save after submit');

-- Time limit: an expired attempt refuses new answers
reset role;
update public.quiz_attempts set submitted_at = null, deadline = now() - interval '1 minute', score = null;
select pg_temp.act_as('92000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.quiz_save((select id from public.quiz_attempts limit 1), '92000000-0000-0000-0000-000000000a02', 2, false)$$, 'save after deadline');
-- Organizers build questions and read attempts; students cannot write questions
reset role;
select pg_temp.act_as('92000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$insert into public.quiz_questions (round_id, position, prompt, options, correct_index) values ('92000000-0000-0000-0000-0000000000f1', 9, 'x', '["a","b"]', 0)$$, 'student writes question');
select pg_temp.act_as('92000000-0000-0000-0000-0000000000a1');
insert into public.quiz_questions (round_id, position, prompt, options, correct_index) values ('92000000-0000-0000-0000-0000000000f1', 3, 'Three?', '["a","b"]', 0);
do $$ begin
  assert (select count(*) from public.quiz_questions) = 3, 'organizer reads and writes questions';
  assert (select count(*) from public.quiz_attempts) = 1, 'organizer reads attempts';
end $$;
reset role;
