-- Team workspace: channels, messages, tasks, files and storage stay inside the team.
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
insert into public.colleges (id, name, slug) values ('90000000-0000-0000-0000-000000000001', 'Team College', 'team-college');
insert into auth.users (id, email) values
  ('90000000-0000-0000-0000-0000000000a1', 'org@t.test'),
  ('90000000-0000-0000-0000-0000000000b1', 'lead@t.test'),
  ('90000000-0000-0000-0000-0000000000b2', 'mate@t.test'),
  ('90000000-0000-0000-0000-0000000000c1', 'outsider@t.test');
insert into public.events (id, college_id, created_by, title, status, team_min, team_max) values
  ('90000000-0000-0000-0000-0000000000e1', '90000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-0000000000a1', 'Team Hack', 'published', 1, 4);
insert into public.teams (id, event_id, name, leader_id) values
  ('90000000-0000-0000-0000-0000000000d1', '90000000-0000-0000-0000-0000000000e1', 'Byte Me', '90000000-0000-0000-0000-0000000000b1');
insert into public.team_members (team_id, user_id) values
  ('90000000-0000-0000-0000-0000000000d1', '90000000-0000-0000-0000-0000000000b1'),
  ('90000000-0000-0000-0000-0000000000d1', '90000000-0000-0000-0000-0000000000b2');

-- Members chat in #general, which every team gets
select pg_temp.act_as('90000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert (select count(*) from public.team_channels where name = 'general') = 1, 'general channel exists';
end $$;
insert into public.team_channels (team_id, name, created_by) values
  ('90000000-0000-0000-0000-0000000000d1', 'round-2', '90000000-0000-0000-0000-0000000000b2');
insert into public.team_messages (team_id, channel_id, body)
select team_id, id, 'Calibration finished' from public.team_channels where name = 'general';
select pg_temp.expect_error($$insert into public.team_channels (team_id, name, created_by) values
  ('90000000-0000-0000-0000-0000000000d1', 'Bad Name!', '90000000-0000-0000-0000-0000000000b2')$$, 'channel names are slugs');

-- Tasks: assign to members only; done tasks show in activity
insert into public.team_tasks (id, team_id, title, assignee_id) values
  ('90000000-0000-0000-0000-0000000000f1', '90000000-0000-0000-0000-0000000000d1', 'Architecture note', '90000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$insert into public.team_tasks (team_id, title, assignee_id) values
  ('90000000-0000-0000-0000-0000000000d1', 'Sneaky', '90000000-0000-0000-0000-0000000000c1')$$, 'outsiders cannot be assigned');
update public.team_tasks set status = 'done' where id = '90000000-0000-0000-0000-0000000000f1';

-- Files: metadata row and storage object under the team folder
insert into public.team_files (team_id, name, path, size_bytes) values
  ('90000000-0000-0000-0000-0000000000d1', 'demo.mp4', '90000000-0000-0000-0000-0000000000d1/demo.mp4', 1024);
insert into storage.objects (bucket_id, name) values ('team-files', '90000000-0000-0000-0000-0000000000d1/demo.mp4');
select pg_temp.expect_error($$insert into public.team_files (team_id, name, path) values
  ('90000000-0000-0000-0000-0000000000d1', 'x', 'elsewhere/x')$$, 'files live under the team folder');

do $$ begin
  assert (select array_agg(kind order by id) from public.team_activity)
       = array['joined', 'joined', 'task_created', 'task_done', 'file_uploaded'], 'activity feed records work';
end $$;

-- Outsiders see and write nothing
reset role;
select set_config('test.channel', (select id::text from public.team_channels where name = 'general'), false);
select pg_temp.act_as('90000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert not exists (select 1 from public.team_channels), 'channels hidden';
  assert not exists (select 1 from public.team_messages), 'messages hidden';
  assert not exists (select 1 from public.team_tasks), 'tasks hidden';
  assert not exists (select 1 from public.team_files), 'files hidden';
  assert not exists (select 1 from public.team_activity), 'activity hidden';
  assert not exists (select 1 from storage.objects where bucket_id = 'team-files'), 'storage hidden';
end $$;
select pg_temp.expect_error(format($$insert into public.team_messages (team_id, channel_id, body)
  values ('90000000-0000-0000-0000-0000000000d1', %L, 'hi')$$, current_setting('test.channel')), 'outsiders cannot post');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('team-files', '90000000-0000-0000-0000-0000000000d1/evil.sh')$$, 'outsiders cannot upload');

-- A member who leaves loses access and their tasks are unassigned
reset role;
update public.team_tasks set status = 'todo';
delete from public.team_members where user_id = '90000000-0000-0000-0000-0000000000b2';
do $$ begin
  assert (select assignee_id from public.team_tasks) is null, 'tasks go back to the pool';
end $$;
select pg_temp.act_as('90000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert not exists (select 1 from public.team_messages), 'former members lose access';
end $$;

-- Only the leader can delete a channel, never #general
select pg_temp.act_as('90000000-0000-0000-0000-0000000000b1');
delete from public.team_channels where name = 'general';
delete from public.team_channels where name = 'round-2';
do $$ begin
  assert (select array_agg(name) from public.team_channels) = array['general'], 'leader deletes round-2 but not general';
end $$;
\echo 'workspace_test passed'
