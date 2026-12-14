-- Behaviour tests for Orin's database rules. Run with scripts/test-db.sh.
-- Every block raises an exception (and stops the run) if a rule does not hold.
\set ON_ERROR_STOP 1

-- Helpers ---------------------------------------------------------------------
create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then
    execute 'set role anon';
  else
    execute 'set role authenticated';
  end if;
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

-- Fixture users ---------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'super@orin.test', '{"full_name":"Super Admin"}'),
  ('00000000-0000-0000-0000-00000000000b', 'dean@orin.test', '{"full_name":"Dean Rao"}'),
  ('00000000-0000-0000-0000-00000000000c', 'club@orin.test', '{"full_name":"Club Lead"}'),
  ('00000000-0000-0000-0000-00000000000d', 'student@orin.test', '{"name":"Asha Student"}'),
  ('00000000-0000-0000-0000-00000000000e', 'other@orin.test', '{}');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-00000000000a';

do $$ begin
  assert (select count(*) from public.profiles) = 5, 'profiles are created for new users';
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000d') = 'Asha Student',
    'name is taken from metadata';
end $$;

-- A student cannot promote themselves ------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error(
  $$update public.profiles set role = 'super_admin' where id = auth.uid()$$, 'self promotion');
update public.profiles set full_name = 'Asha S', headline = 'CS sophomore' where id = auth.uid();
do $$ begin
  assert (select count(*) from public.profiles where id <> auth.uid() and full_name = 'x') = 0;
  -- updating someone else silently matches nothing under RLS
  update public.profiles set full_name = 'x' where id = '00000000-0000-0000-0000-00000000000c';
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'Club Lead',
    'cannot edit another profile';
end $$;

-- College admin request → approved by super admin creates the college ------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.college_admin_requests (user_id, college_name, college_city, designation)
values (auth.uid(), 'Northfield Institute of Technology', 'Pune', 'Dean of Students');
select pg_temp.expect_error(
  $$select public.review_college_admin_request(
      (select id from public.college_admin_requests limit 1), true, null)$$, 'non-admin approving');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.review_college_admin_request((select id from public.college_admin_requests limit 1), true, 'Welcome');
reset role;
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'college_admin';
  assert exists (select 1 from public.colleges where slug = 'northfield-institute-of-technology');
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000b') = 1;
  assert (select count(*) from public.audit_log where action = 'college_admin_request.approve') = 1;
end $$;

-- Students join a college; organizer request reviewed by that college's admin -----
reset role;
insert into public.colleges (name, slug) values ('Other College', 'other-college');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update public.profiles set college_id = (select id from public.colleges where slug = 'northfield-institute-of-technology'),
  onboarded_at = now() where id = auth.uid();
select pg_temp.expect_error(
  $$update public.profiles set college_id = (select id from public.colleges where slug = 'other-college') where id = auth.uid()$$,
  'changing college after it is set');
insert into public.organizer_requests (user_id, college_id, club_name, reason)
values (auth.uid(), public.my_college_id(), 'Coding Club', 'We run the annual hackathon');
select pg_temp.expect_error(
  $$insert into public.organizer_requests (user_id, college_id, club_name)
    values (auth.uid(), public.my_college_id(), 'Second pending')$$, 'two pending requests');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.organizer_requests) = 1, 'college admin sees requests for own college';
end $$;
select public.review_organizer_request((select id from public.organizer_requests limit 1), true, null);
reset role;
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'organizer';
end $$;

-- Organizer creates an event; client cannot set status directly --------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.events (college_id, created_by, title, status, starts_at, view_count)
values (public.my_college_id(), auth.uid(), 'HackNorth 2027', 'published', now() + interval '30 days', 999);
do $$ begin
  assert (select status from public.events) = 'draft', 'new events always start as draft';
  assert (select view_count from public.events) = 0, 'view count cannot be seeded';
  assert public.is_event_owner((select id from public.events)), 'creator becomes owner';
end $$;
select pg_temp.expect_error($$update public.events set status = 'published'$$, 'status via plain update');
select pg_temp.expect_error(
  $$insert into public.events (college_id, created_by, title)
    values ((select id from public.colleges where slug = 'other-college'), auth.uid(), 'Wrong college')$$,
  'event at another college');
insert into public.rounds (event_id, name, type, position) values
  ((select id from public.events), 'Idea submission', 'submission', 1),
  ((select id from public.events), 'Grand finale', 'presentation', 2);

-- Draft is invisible to others -------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from public.events) = 0, 'students cannot see drafts';
  assert (select count(*) from public.rounds) = 0, 'or their rounds';
end $$;
select pg_temp.act_as(null);
do $$ begin assert (select count(*) from public.events) = 0, 'anon cannot see drafts'; end $$;

-- Lifecycle: organizer submits, organizer cannot self-approve, admin approves ---------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select public.transition_event_status((select id from public.events), 'pending_approval');
select pg_temp.expect_error(
  $$select public.transition_event_status((select id from public.events), 'published')$$, 'organizer self-approve');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select pg_temp.expect_error(
  $$select public.transition_event_status('00000000-0000-0000-0000-000000000000', 'published')$$, 'stranger transition');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select public.transition_event_status((select id from public.events), 'published', 'Looks great');
select pg_temp.expect_error(
  $$select public.transition_event_status((select id from public.events), 'completed')$$, 'skipping stages');

-- Published: visible to everyone, views counted, recently viewed capped ----------------
select pg_temp.act_as(null);
do $$ begin assert (select count(*) from public.events) = 1, 'anon sees published event'; end $$;
select public.track_event_view((select id from public.events));
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select public.track_event_view((select id from public.events));
do $$ begin
  assert (select view_count from public.events) = 2, 'views are counted';
  assert (select count(*) from public.recently_viewed) = 1, 'recently viewed recorded';
  assert (select count(*) from public.rounds) = 2, 'rounds visible once published';
  assert (select count(*) from public.notifications) = 0, 'student sees no one else''s notifications';
end $$;

-- Registration and private data --------------------------------------------------------
select public.register_solo((select id from public.events));
do $$ begin
  update public.registrations set status = 'approved';
  assert (select status from public.registrations) = 'pending', 'student cannot approve own registration';
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
do $$ begin assert (select count(*) from public.registrations) = 0, 'others cannot see registrations'; end $$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
update public.registrations set status = 'approved';
do $$ begin assert (select status from public.registrations) = 'approved', 'organizer approves'; end $$;

-- Audit log scoping -------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
do $$ begin assert (select count(*) from public.audit_log) = 0, 'students cannot read audit log'; end $$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from public.audit_log) >= 2, 'college admin reads own college log'; end $$;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error(
  $$select public.log_action('fake', 'x', null, null, '{}')$$, 'clients cannot write audit log');

-- Revoke and suspend ----------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error(
  $$select public.revoke_organizer('00000000-0000-0000-0000-00000000000c', '')$$, 'revoke needs a reason');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.set_college_status((select id from public.colleges where slug = 'northfield-institute-of-technology'),
  'suspended', 'Policy review');
select pg_temp.act_as(null);
do $$ begin assert (select count(*) from public.events) = 0, 'suspended college events are hidden'; end $$;

reset role;
