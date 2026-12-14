-- Behaviour tests for the organizer tools.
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
insert into public.colleges (id, name, slug) values ('30000000-0000-0000-0000-000000000001', 'Org College', 'org-college');
insert into auth.users (id, email) values
  ('30000000-0000-0000-0000-0000000000a1', 'owner@o.test'),
  ('30000000-0000-0000-0000-0000000000a2', 'helper@o.test'),
  ('30000000-0000-0000-0000-0000000000b1', 'student@o.test');
update public.profiles set role = 'organizer', college_id = '30000000-0000-0000-0000-000000000001'
 where id = '30000000-0000-0000-0000-0000000000a1';

select pg_temp.act_as('30000000-0000-0000-0000-0000000000a1');
insert into public.events (id, college_id, title, starts_at)
values ('30000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-000000000001', 'Builder Event', now() + interval '1 day');

-- Rounds builder: insert, reorder, delete
select count(*) from public.save_rounds('30000000-0000-0000-0000-0000000000e1',
  '[{"name":"Ideas","type":"submission","rubric":[{"name":"Innovation","max":10}]},{"name":"Demo","type":"presentation"}]');
do $$ begin
  assert (select count(*) from public.rounds) = 2;
  assert (select name from public.rounds where position = 1) = 'Ideas';
end $$;
reset role;
select set_config('test.ideas', (select id::text from public.rounds where name = 'Ideas'), false);
select set_config('test.demo', (select id::text from public.rounds where name = 'Demo'), false);
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a1');
select count(*) from public.save_rounds('30000000-0000-0000-0000-0000000000e1',
  jsonb_build_array(
    jsonb_build_object('id', current_setting('test.demo'), 'name', 'Demo day', 'type', 'presentation'),
    jsonb_build_object('id', current_setting('test.ideas'), 'name', 'Ideas', 'type', 'submission'),
    jsonb_build_object('name', 'Finals', 'type', 'interview')));
do $$ begin
  assert (select name from public.rounds where position = 1) = 'Demo day', 'reordered and renamed';
  assert (select id::text from public.rounds where position = 2) = current_setting('test.ideas'), 'ids are kept';
  assert (select count(*) from public.rounds) = 3;
end $$;

-- Only organizers can save rounds
select pg_temp.act_as('30000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.save_rounds('30000000-0000-0000-0000-0000000000e1', '[]')$$, 'stranger saving rounds');

-- Co-organizer by email
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a1');
select public.add_co_organizer('30000000-0000-0000-0000-0000000000e1', 'HELPER@o.test');
select pg_temp.expect_error($$select public.add_co_organizer('30000000-0000-0000-0000-0000000000e1', 'nobody@o.test')$$, 'unknown email');
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert public.is_event_organizer('30000000-0000-0000-0000-0000000000e1'), 'helper can now manage the event';
end $$;
select pg_temp.expect_error(
  $$select public.add_co_organizer('30000000-0000-0000-0000-0000000000e1', 'student@o.test')$$, 'co-organizers cannot invite');

-- Duplicate keeps rounds, clears dates
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a1');
select public.duplicate_event('30000000-0000-0000-0000-0000000000e1');
do $$ begin
  assert (select count(*) from public.events where title = 'Copy of Builder Event' and status = 'draft' and starts_at is null) = 1;
  assert (select count(*) from public.rounds r join public.events e on e.id = r.event_id where e.title = 'Copy of Builder Event') = 3;
end $$;

-- Check-in and outcomes
reset role;
update public.events set status = 'in_progress' where id = '30000000-0000-0000-0000-0000000000e1';
insert into public.registrations (id, event_id, user_id, status) values
  ('30000000-0000-0000-0000-0000000000c1', '30000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000b1', 'approved');
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select already from public.check_in('30000000-0000-0000-0000-0000000000c1')) = false, 'first scan checks in';
  assert (select already from public.check_in('30000000-0000-0000-0000-0000000000c1')) = true, 'second scan says already in';
end $$;
select public.set_round_outcomes(current_setting('test.ideas')::uuid, array['30000000-0000-0000-0000-0000000000c1'::uuid], '{}');
select pg_temp.act_as('30000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select * from public.check_in('30000000-0000-0000-0000-0000000000c1')$$, 'student checking in');
do $$ begin
  assert (select outcome from public.round_outcomes) = 'advanced', 'student sees their outcome';
end $$;

-- Removing a round with submissions is refused
reset role;
insert into public.submissions (round_id, registration_id, content)
values (current_setting('test.ideas')::uuid, '30000000-0000-0000-0000-0000000000c1', 'x');
select pg_temp.act_as('30000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.save_rounds('30000000-0000-0000-0000-0000000000e1', '[{"name":"Only"}]')$$,
  'removing a round with submissions');
reset role;
