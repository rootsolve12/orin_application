-- Behaviour tests for registering, teams, capacity and withdrawal.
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
insert into public.colleges (id, name, slug) values ('10000000-0000-0000-0000-000000000001', 'Team College', 'team-college');
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-0000000000a1', 'org@t.test'),
  ('10000000-0000-0000-0000-0000000000b1', 's1@t.test'),
  ('10000000-0000-0000-0000-0000000000b2', 's2@t.test'),
  ('10000000-0000-0000-0000-0000000000b3', 's3@t.test'),
  ('10000000-0000-0000-0000-0000000000b4', 's4@t.test');
update public.profiles set role = 'organizer', college_id = '10000000-0000-0000-0000-000000000001'
 where id = '10000000-0000-0000-0000-0000000000a1';
insert into public.events (id, college_id, created_by, title, status, team_min, team_max, capacity, starts_at)
values
  ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-0000000000a1', 'Team Hack', 'published', 2, 2, 3, now() + interval '7 days'),
  ('10000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-0000000000a1', 'Solo Talk', 'draft', 1, 1, null, now() + interval '7 days');

-- Direct inserts are no longer allowed
select pg_temp.act_as('10000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error(
  $$insert into public.registrations (event_id, user_id) values ('10000000-0000-0000-0000-0000000000e1', auth.uid())$$,
  'direct registration insert');

-- Team event: solo is refused, a team is created, then joined by code
select pg_temp.expect_error($$select public.register_solo('10000000-0000-0000-0000-0000000000e1')$$, 'solo on team event');
select public.register_new_team('10000000-0000-0000-0000-0000000000e1', 'Byte Me');
select pg_temp.expect_error(
  $$select public.register_new_team('10000000-0000-0000-0000-0000000000e1', 'Twice')$$, 'registering twice');

reset role;
select set_config('test.code', (select join_code from public.teams where name = 'Byte Me'), false);

select pg_temp.act_as('10000000-0000-0000-0000-0000000000b2');
select public.register_join_team(current_setting('test.code'));
do $$ begin
  assert (select count(*) from public.registrations) = 2, 'teammates see each other''s registrations';
end $$;

select pg_temp.act_as('10000000-0000-0000-0000-0000000000b3');
select pg_temp.expect_error($$select public.register_join_team(current_setting('test.code'))$$, 'team is full');
select pg_temp.expect_error($$select public.register_join_team('NOPE1234')$$, 'unknown code');

-- Capacity 3 people: third person (new team) is waitlisted
select public.register_new_team('10000000-0000-0000-0000-0000000000e1', 'Late Team');
do $$ begin
  assert (select status from public.registrations where user_id = auth.uid()) = 'pending', 'third seat still free';
end $$;
select pg_temp.act_as('10000000-0000-0000-0000-0000000000b4');
select public.register_new_team('10000000-0000-0000-0000-0000000000e1', 'Very Late');
do $$ begin
  assert (select status from public.registrations where user_id = auth.uid()) = 'waitlisted', 'over capacity is waitlisted';
end $$;

-- Draft events cannot be registered for
select pg_temp.expect_error($$select public.register_solo('10000000-0000-0000-0000-0000000000e2')$$, 'draft event');

-- Public counts
select pg_temp.act_as(null);
do $$ begin
  assert (select registrations from public.event_registration_counts(array['10000000-0000-0000-0000-0000000000e1'::uuid])) = 4,
    'anyone sees the registration count';
  assert not exists (select 1 from public.event_registration_counts(array['10000000-0000-0000-0000-0000000000e2'::uuid])),
    'no counts for hidden events';
end $$;

-- Withdraw leaves the team
select pg_temp.act_as('10000000-0000-0000-0000-0000000000b2');
select public.withdraw_registration('10000000-0000-0000-0000-0000000000e1');
reset role;
do $$ begin
  assert (select status from public.registrations where user_id = '10000000-0000-0000-0000-0000000000b2') = 'withdrawn';
  assert (select count(*) from public.team_members tm join public.teams t on t.id = tm.team_id where t.name = 'Byte Me') = 1,
    'withdrawing leaves the team';
end $$;
