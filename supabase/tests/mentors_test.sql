-- Mentor queue and incident log rules.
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
insert into public.colleges (id, name, slug) values
  ('98000000-0000-0000-0000-000000000001', 'Mentor College', 'mentor-college'),
  ('98000000-0000-0000-0000-000000000002', 'Other Mentor College', 'other-mentor-college');
insert into auth.users (id, email) values
  ('98000000-0000-0000-0000-0000000000a1', 'org@m.test'),
  ('98000000-0000-0000-0000-0000000000b1', 'st@m.test'),
  ('98000000-0000-0000-0000-0000000000b2', 'st2@m.test'),
  ('98000000-0000-0000-0000-0000000000c1', 'otherorg@m.test'),
  ('98000000-0000-0000-0000-0000000000d1', 'root@m.test');
update public.profiles set role = 'organizer', college_id = '98000000-0000-0000-0000-000000000001' where id = '98000000-0000-0000-0000-0000000000a1';
update public.profiles set college_id = '98000000-0000-0000-0000-000000000001' where id in ('98000000-0000-0000-0000-0000000000b1', '98000000-0000-0000-0000-0000000000b2');
update public.profiles set role = 'organizer', college_id = '98000000-0000-0000-0000-000000000002' where id = '98000000-0000-0000-0000-0000000000c1';
update public.profiles set role = 'super_admin' where id = '98000000-0000-0000-0000-0000000000d1';

-- A student asks; they cannot ask for another college or set an answer.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b1');
insert into public.mentor_requests (id, college_id, topic, message)
  values ('98000000-0000-0000-0000-0000000000e1', '98000000-0000-0000-0000-000000000001', 'Pitch deck', 'Can someone review my pitch deck?');
select pg_temp.expect_error($$insert into public.mentor_requests (college_id, topic, message) values ('98000000-0000-0000-0000-000000000002', 'Elsewhere', 'Asking the wrong college entirely')$$, 'ask another college');
select pg_temp.expect_error($$insert into public.mentor_requests (college_id, topic, message, status, answer) values ('98000000-0000-0000-0000-000000000001', 'Self', 'Answering myself right away', 'answered', 'done')$$, 'pre-answered request');

-- Another student cannot read it; the college organizer can; the other college's organizer cannot.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b2');
do $$ begin if (select count(*) from public.mentor_requests) <> 0 then raise exception 'FAIL: other student sees request'; end if; end $$;
select pg_temp.act_as('98000000-0000-0000-0000-0000000000c1');
do $$ begin if (select count(*) from public.mentor_requests) <> 0 then raise exception 'FAIL: other college sees request'; end if; end $$;
select pg_temp.expect_error($$select public.mentor_claim('98000000-0000-0000-0000-0000000000e1')$$, 'other college claims');
select pg_temp.act_as('98000000-0000-0000-0000-0000000000a1');
do $$ begin if (select count(*) from public.mentor_requests) <> 1 then raise exception 'FAIL: organizer cannot see request'; end if; end $$;
select public.mentor_claim('98000000-0000-0000-0000-0000000000e1');
select pg_temp.expect_error($$select public.mentor_claim('98000000-0000-0000-0000-0000000000e1')$$, 'claim twice');
select public.mentor_answer('98000000-0000-0000-0000-0000000000e1', 'Lead with the problem, then the numbers.');

-- The student sees the answer and the notification; students cannot answer or claim.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000b1');
do $$ begin
  if (select answer from public.mentor_requests where id = '98000000-0000-0000-0000-0000000000e1') is null then raise exception 'FAIL: no answer visible'; end if;
  if (select count(*) from public.notifications where user_id = '98000000-0000-0000-0000-0000000000b1' and type = 'mentor_answered') <> 1 then raise exception 'FAIL: no answer notification'; end if;
end $$;
select pg_temp.expect_error($$select public.mentor_answer('98000000-0000-0000-0000-0000000000e1', 'student answering')$$, 'student answers');
select public.mentor_close('98000000-0000-0000-0000-0000000000e1');

-- At most three open requests.
insert into public.mentor_requests (college_id, topic, message) values ('98000000-0000-0000-0000-000000000001', 'One', 'First open request here');
insert into public.mentor_requests (college_id, topic, message) values ('98000000-0000-0000-0000-000000000001', 'Two', 'Second open request here');
insert into public.mentor_requests (college_id, topic, message) values ('98000000-0000-0000-0000-000000000001', 'Three', 'Third open request here');
select pg_temp.expect_error($$insert into public.mentor_requests (college_id, topic, message) values ('98000000-0000-0000-0000-000000000001', 'Four', 'Fourth open request here')$$, 'fourth open request');

-- Incidents: anyone reads, only a platform admin writes.
select pg_temp.act_as('98000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$insert into public.platform_incidents (title) values ('Organizer posting')$$, 'organizer posts incident');
select pg_temp.act_as('98000000-0000-0000-0000-0000000000d1');
insert into public.platform_incidents (id, title, severity) values ('98000000-0000-0000-0000-0000000000f1', 'Sign-in codes delayed', 'minor');
update public.platform_incidents set status = 'resolved' where id = '98000000-0000-0000-0000-0000000000f1';
do $$ begin if (select resolved_at from public.platform_incidents where id = '98000000-0000-0000-0000-0000000000f1') is null then raise exception 'FAIL: resolved_at not stamped'; end if; end $$;
select pg_temp.act_as(null);
do $$ begin if (select count(*) from public.platform_incidents) <> 1 then raise exception 'FAIL: anon cannot read incidents'; end if; end $$;
reset role;
select 'mentors ok';
