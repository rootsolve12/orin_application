-- Behaviour tests for college admin powers: organizer requests, event approval, revoking organizers.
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
  ('40000000-0000-0000-0000-000000000001', 'Home College', 'home-college'),
  ('40000000-0000-0000-0000-000000000002', 'Other College', 'other-college');
insert into auth.users (id, email) values
  ('40000000-0000-0000-0000-0000000000a1', 'admin@c.test'),
  ('40000000-0000-0000-0000-0000000000a2', 'otheradmin@c.test'),
  ('40000000-0000-0000-0000-0000000000b1', 'applicant@c.test');
update public.profiles set role = 'college_admin', college_id = '40000000-0000-0000-0000-000000000001'
 where id = '40000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'college_admin', college_id = '40000000-0000-0000-0000-000000000002'
 where id = '40000000-0000-0000-0000-0000000000a2';
update public.profiles set college_id = '40000000-0000-0000-0000-000000000001'
 where id = '40000000-0000-0000-0000-0000000000b1';

-- Applicant asks to organize
select pg_temp.act_as('40000000-0000-0000-0000-0000000000b1');
insert into public.organizer_requests (id, user_id, college_id, club_name)
values ('40000000-0000-0000-0000-0000000000f1', '40000000-0000-0000-0000-0000000000b1',
        '40000000-0000-0000-0000-000000000001', 'Robotics Club');

-- Another college's admin cannot see or approve it
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from public.organizer_requests) = 0, 'other admin sees nothing';
end $$;
select pg_temp.expect_error(
  $$select public.review_organizer_request('40000000-0000-0000-0000-0000000000f1', true)$$, 'other college approving');

-- Home admin sees and approves
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert (select count(*) from public.organizer_requests) = 1, 'home admin sees the request';
end $$;
select public.review_organizer_request('40000000-0000-0000-0000-0000000000f1', true, 'Welcome');
do $$ begin
  assert (select role from public.profiles where id = '40000000-0000-0000-0000-0000000000b1') = 'organizer';
end $$;

-- New organizer creates an event and submits it for approval
select pg_temp.act_as('40000000-0000-0000-0000-0000000000b1');
insert into public.events (id, college_id, title, starts_at)
values ('40000000-0000-0000-0000-0000000000e1', '40000000-0000-0000-0000-000000000001', 'Robo Wars', now() + interval '3 days');
select public.transition_event_status('40000000-0000-0000-0000-0000000000e1', 'pending_approval');
select pg_temp.expect_error(
  $$select public.transition_event_status('40000000-0000-0000-0000-0000000000e1', 'published')$$, 'organizer self-publishing');

-- Other college's admin cannot publish it; the home admin can
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error(
  $$select public.transition_event_status('40000000-0000-0000-0000-0000000000e1', 'published')$$, 'other admin publishing');
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a1');
select public.transition_event_status('40000000-0000-0000-0000-0000000000e1', 'published');
do $$ begin
  assert (select status from public.events where id = '40000000-0000-0000-0000-0000000000e1') = 'published';
end $$;

-- Revoking needs a reason, and hands the event to the admin
select pg_temp.expect_error(
  $$select public.revoke_organizer('40000000-0000-0000-0000-0000000000b1', ' ')$$, 'revoke without reason');
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error(
  $$select public.revoke_organizer('40000000-0000-0000-0000-0000000000b1', 'no')$$, 'other admin revoking');
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a1');
select public.revoke_organizer('40000000-0000-0000-0000-0000000000b1', 'Club disbanded');

select pg_temp.act_as('40000000-0000-0000-0000-0000000000b1');
do $$ begin
  assert (select role from public.profiles where id = '40000000-0000-0000-0000-0000000000b1') = 'student';
  assert not public.is_event_organizer('40000000-0000-0000-0000-0000000000e1'), 'revoked organizer loses the event';
end $$;
select pg_temp.act_as('40000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert public.is_event_owner('40000000-0000-0000-0000-0000000000e1'), 'admin now owns the event';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.notifications
           where user_id = '40000000-0000-0000-0000-0000000000b1' and type = 'organizer_revoked') = 1;
end $$;
