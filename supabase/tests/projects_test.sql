-- Project Studio: access, versions, restore and submitting to a round.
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
insert into public.colleges (id, name, slug) values ('b0000000-0000-0000-0000-000000000001', 'Studio College', 'studio-college');
insert into auth.users (id, email) values
  ('b0000000-0000-0000-0000-0000000000a1', 'org@s.test'),
  ('b0000000-0000-0000-0000-0000000000b1', 'lead@s.test'),
  ('b0000000-0000-0000-0000-0000000000b2', 'mate@s.test'),
  ('b0000000-0000-0000-0000-0000000000c1', 'outsider@s.test');
insert into public.events (id, college_id, created_by, title, status, team_min, team_max) values
  ('b0000000-0000-0000-0000-0000000000e1', 'b0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-0000000000a1', 'Studio Hack', 'in_progress', 1, 4);
insert into public.rounds (id, event_id, name, position, starts_at, ends_at) values
  ('b0000000-0000-0000-0000-0000000000f1', 'b0000000-0000-0000-0000-0000000000e1', 'Round 1', 1, now() - interval '1 day', now() + interval '1 day'),
  ('b0000000-0000-0000-0000-0000000000f2', 'b0000000-0000-0000-0000-0000000000e1', 'Round 2', 2, now() - interval '3 days', now() - interval '1 day');
insert into public.teams (id, event_id, name, leader_id) values
  ('b0000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-0000000000e1', 'Byte Me', 'b0000000-0000-0000-0000-0000000000b1');
insert into public.team_members (team_id, user_id) values
  ('b0000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-0000000000b1'),
  ('b0000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-0000000000b2');
insert into public.registrations (id, event_id, user_id, team_id, status) values
  ('b0000000-0000-0000-0000-000000000c01', 'b0000000-0000-0000-0000-0000000000e1', 'b0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-0000000000d1', 'approved'),
  ('b0000000-0000-0000-0000-000000000c02', 'b0000000-0000-0000-0000-0000000000e1', 'b0000000-0000-0000-0000-0000000000b2', 'b0000000-0000-0000-0000-0000000000d1', 'approved');

-- A project linked to a team follows the team's event
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b1');
insert into public.projects (id, name, pitch, description, team_id)
values ('b0000000-0000-0000-0000-000000000901', 'FloodLine', 'Flood alerts', 'Sensors and a model.', 'b0000000-0000-0000-0000-0000000000d1');
do $$ begin
  assert (select event_id from public.projects) = 'b0000000-0000-0000-0000-0000000000e1', 'event follows the team';
end $$;
select pg_temp.expect_error($$insert into public.projects (name, repo_url) values ('Bad', 'https://evil.example/x/y')$$, 'only github repos');
select pg_temp.expect_error($$update public.projects set owner_id = 'b0000000-0000-0000-0000-0000000000b2'$$, 'owner is fixed');

-- Teammates can open and edit it, outsiders cannot
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b2');
update public.projects set pitch = 'Hyperlocal flood alerts' where id = 'b0000000-0000-0000-0000-000000000901';
do $$ begin
  assert (select pitch from public.projects) = 'Hyperlocal flood alerts', 'teammates can edit';
end $$;
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert not exists (select 1 from public.projects), 'outsiders see nothing';
end $$;
select pg_temp.expect_error($$select public.save_project_version('b0000000-0000-0000-0000-000000000901', 'x')$$, 'outsiders cannot version');
select pg_temp.expect_error($$insert into public.projects (name, team_id) values ('Hijack', 'b0000000-0000-0000-0000-0000000000d1')$$, 'cannot attach to someone else''s team');

-- Versions and restore
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b1');
select public.save_project_version('b0000000-0000-0000-0000-000000000901', 'First draft');
update public.projects set name = 'FloodLine v2', repo_url = 'https://github.com/byteme/floodline';
select public.save_project_version('b0000000-0000-0000-0000-000000000901', 'Renamed');
select public.restore_project_version((select id from public.project_versions where number = 1));
do $$ begin
  assert (select name from public.projects) = 'FloodLine', 'restore puts the name back';
  assert (select repo_url from public.projects) is null, 'restore puts the repo back';
  assert (select count(*) from public.project_versions) = 3, 'restoring adds a version';
  assert (select label from public.project_versions where number = 3) = 'Restored v1', 'labelled';
end $$;

-- Submitting
select pg_temp.expect_error($$select public.submit_project('b0000000-0000-0000-0000-000000000901', 'b0000000-0000-0000-0000-0000000000f2')$$, 'closed rounds reject submissions');
update public.projects set repo_url = 'https://github.com/byteme/floodline';
select public.submit_project('b0000000-0000-0000-0000-000000000901', 'b0000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from public.submissions) = 1, 'a submission exists';
  assert (select links -> 0 ->> 'url' from public.submissions) = 'https://github.com/byteme/floodline', 'repo is linked';
  assert (select submitted_round_id from public.project_versions where number = 4) = 'b0000000-0000-0000-0000-0000000000f1', 'version records the round';
end $$;
-- Resubmitting updates the same submission
select public.submit_project('b0000000-0000-0000-0000-000000000901', 'b0000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from public.submissions) = 1, 'latest submission replaces the old one';
end $$;

-- A project of another event cannot be submitted here
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$select public.submit_project('b0000000-0000-0000-0000-000000000901', 'b0000000-0000-0000-0000-0000000000f1')$$, 'outsiders cannot submit');

-- Storage follows the same rule; organizers of the event can read
reset role;
insert into storage.objects (bucket_id, name) values ('project-files', 'b0000000-0000-0000-0000-000000000901/pitch.pdf');
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert exists (select 1 from storage.objects where bucket_id = 'project-files'), 'teammates read files';
end $$;
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert not exists (select 1 from storage.objects where bucket_id = 'project-files'), 'outsiders do not';
end $$;
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('project-files', 'b0000000-0000-0000-0000-000000000901/x.sh')$$, 'outsiders cannot upload');
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert exists (select 1 from storage.objects where bucket_id = 'project-files'), 'event organizers can review files';
end $$;
\echo 'projects_test passed'
