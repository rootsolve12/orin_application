-- Evaluators: invite, blind queue, conflicts, validated scoring, isolation from other judges.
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
insert into public.colleges (id, name, slug) values ('94000000-0000-0000-0000-000000000001', 'Judge College', 'judge-college');
insert into auth.users (id, email) values
  ('94000000-0000-0000-0000-0000000000a1', 'org@j.test'),
  ('94000000-0000-0000-0000-0000000000b1', 'judge1@j.test'),
  ('94000000-0000-0000-0000-0000000000b2', 'judge2@j.test'),
  ('94000000-0000-0000-0000-0000000000c1', 'team@j.test'),
  ('94000000-0000-0000-0000-0000000000c2', 'out@j.test');
insert into public.events (id, college_id, created_by, title, status) values
  ('94000000-0000-0000-0000-0000000000e1', '94000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-0000000000a1', 'Judged Hack', 'in_progress');
insert into public.rounds (id, event_id, name, type, position, rubric) values
  ('94000000-0000-0000-0000-0000000000f1', '94000000-0000-0000-0000-0000000000e1', 'Final', 'submission', 1, '[{"name":"Idea","max":10},{"name":"Build","max":20}]');
insert into public.registrations (id, event_id, user_id, status) values
  ('94000000-0000-0000-0000-0000000000d1', '94000000-0000-0000-0000-0000000000e1', '94000000-0000-0000-0000-0000000000c1', 'approved');
insert into public.submissions (id, round_id, registration_id, content) values
  ('94000000-0000-0000-0000-000000000501', '94000000-0000-0000-0000-0000000000f1', '94000000-0000-0000-0000-0000000000d1', 'Our build');

-- Only organizers invite; participants cannot be judges
select pg_temp.act_as('94000000-0000-0000-0000-0000000000c2');
select pg_temp.expect_error($$select public.invite_judge('94000000-0000-0000-0000-0000000000e1', 'judge1@j.test')$$, 'outsider invites');
select pg_temp.act_as('94000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.invite_judge('94000000-0000-0000-0000-0000000000e1', 'team@j.test')$$, 'invite a participant');
select public.invite_judge('94000000-0000-0000-0000-0000000000e1', 'judge1@j.test');
select public.invite_judge('94000000-0000-0000-0000-0000000000e1', 'judge2@j.test');

-- Invited but not accepted: no access yet
select pg_temp.act_as('94000000-0000-0000-0000-0000000000b1');
do $$ begin assert (select count(*) from public.submissions) = 0, 'no access before accepting'; end $$;
select pg_temp.expect_error($$select * from public.judge_queue('94000000-0000-0000-0000-0000000000e1')$$, 'queue before accepting');
select public.respond_judge_invite('94000000-0000-0000-0000-0000000000e1', true);
select pg_temp.act_as('94000000-0000-0000-0000-0000000000b2');
select public.respond_judge_invite('94000000-0000-0000-0000-0000000000e1', true);

select pg_temp.act_as('94000000-0000-0000-0000-0000000000b1');
do $$
declare q record;
begin
  select * into q from public.judge_queue('94000000-0000-0000-0000-0000000000e1');
  assert q.label like 'Entry %' and q.status = 'todo', 'blind label, todo';
  assert (select count(*) from public.submissions) = 1, 'sees submission';
  assert (select count(*) from public.registrations) = 0, 'cannot read registrations';
end $$;
select pg_temp.expect_error($$select public.submit_evaluation('94000000-0000-0000-0000-000000000501', '{"Idea": 11, "Build": 5}')$$, 'score above max');
select pg_temp.expect_error($$select public.submit_evaluation('94000000-0000-0000-0000-000000000501', '{"Idea": 5}')$$, 'missing criterion');
select pg_temp.expect_error($$insert into public.scores (submission_id, judge_id, criteria, total) values ('94000000-0000-0000-0000-000000000501', auth.uid(), '{}', 999)$$, 'direct score insert');
insert into public.score_drafts (submission_id, judge_id, criteria) values ('94000000-0000-0000-0000-000000000501', auth.uid(), '{"Idea": 7}');
do $$ begin assert (select status from public.judge_queue('94000000-0000-0000-0000-0000000000e1')) = 'draft', 'draft status'; end $$;
select public.submit_evaluation('94000000-0000-0000-0000-000000000501', '{"Idea": 8, "Build": 15}', 'Solid');
do $$ begin
  assert (select total from public.scores) = 23, 'total computed by the database';
  assert (select count(*) from public.score_drafts) = 0, 'draft cleared';
  assert (select status from public.judge_queue('94000000-0000-0000-0000-0000000000e1')) = 'done', 'done status';
end $$;

-- A second judge never sees the first judge's score and can declare a conflict
select pg_temp.act_as('94000000-0000-0000-0000-0000000000b2');
do $$ begin assert (select count(*) from public.scores) = 0, 'judges are isolated'; end $$;
select public.declare_conflict('94000000-0000-0000-0000-000000000501', 'Mentored this team');
select pg_temp.expect_error($$select public.submit_evaluation('94000000-0000-0000-0000-000000000501', '{"Idea": 1, "Build": 1}')$$, 'score despite conflict');
do $$ begin assert (select status from public.judge_queue('94000000-0000-0000-0000-0000000000e1')) = 'conflict', 'conflict status'; end $$;

-- Organizer sees both the score and the conflict
select pg_temp.act_as('94000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert (select count(*) from public.scores) = 1, 'organizer sees scores';
  assert (select count(*) from public.judge_conflicts) = 1, 'organizer sees conflicts';
end $$;
reset role;
