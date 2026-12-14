-- Institution directory, role management and support tickets stay inside their lanes.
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
  ('96000000-0000-0000-0000-000000000001', 'Home College', 'home-college'),
  ('96000000-0000-0000-0000-000000000002', 'Other College', 'other-college');
insert into auth.users (id, email) values
  ('96000000-0000-0000-0000-0000000000a1', 'root@a.test'),
  ('96000000-0000-0000-0000-0000000000a2', 'cadmin@a.test'),
  ('96000000-0000-0000-0000-0000000000b1', 'mine@a.test'),
  ('96000000-0000-0000-0000-0000000000b2', 'theirs@a.test');
update public.profiles set role = 'super_admin' where id = '96000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'college_admin', college_id = '96000000-0000-0000-0000-000000000001' where id = '96000000-0000-0000-0000-0000000000a2';
update public.profiles set college_id = '96000000-0000-0000-0000-000000000001', full_name = 'My Student' where id = '96000000-0000-0000-0000-0000000000b1';
update public.profiles set college_id = '96000000-0000-0000-0000-000000000002', full_name = 'Their Student' where id = '96000000-0000-0000-0000-0000000000b2';

-- Directory: college admin sees only their own students; students cannot call it
select pg_temp.act_as('96000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from public.college_students()) = 1, 'directory limited to own college';
  assert (select full_name from public.college_students()) = 'My Student', 'right student';
end $$;
select pg_temp.act_as('96000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select * from public.college_students()$$, 'student reads directory');
select pg_temp.expect_error($$select * from public.admin_users()$$, 'student lists users');
select pg_temp.expect_error($$select public.set_user_role(auth.uid(), 'super_admin', 'me')$$, 'self-promotion');
select pg_temp.expect_error($$select public.admin_platform_stats()$$, 'student reads platform stats');

-- Role management: super admin only, audited, never on self
select pg_temp.act_as('96000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$select public.set_user_role('96000000-0000-0000-0000-0000000000b1', 'organizer', 'nope')$$, 'college admin changes roles');
select pg_temp.act_as('96000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.set_user_role(auth.uid(), 'student', 'oops')$$, 'super admin demotes self');
select public.set_user_role('96000000-0000-0000-0000-0000000000b1', 'organizer', 'Verified club lead');
do $$ begin
  assert (select role from public.profiles where id = '96000000-0000-0000-0000-0000000000b1') = 'organizer', 'role changed';
  assert (select count(*) from public.audit_log where action = 'user.role') = 1, 'audited';
  assert (select count(*) from public.admin_users('theirs')) = 1, 'search works';
  assert (public.admin_platform_stats() -> 'users_by_role' ->> 'super_admin')::int = 1, 'stats';
end $$;
select pg_temp.expect_error($$select public.set_user_role('96000000-0000-0000-0000-0000000000b1', 'student', 'x')$$, 'reason too short');

-- Support: users see their own tickets, staff see all and replies move status
select pg_temp.act_as('96000000-0000-0000-0000-0000000000b2');
insert into public.support_tickets (id, subject, category) values ('96000000-0000-0000-0000-000000000f01', 'Certificate missing', 'certificate');
insert into public.support_messages (ticket_id, body) values ('96000000-0000-0000-0000-000000000f01', 'Please help');
select pg_temp.expect_error($$insert into public.support_messages (ticket_id, body, is_staff) values ('96000000-0000-0000-0000-000000000f01', 'fake staff', true)$$, 'user posts as staff');
select pg_temp.act_as('96000000-0000-0000-0000-0000000000b1');
do $$ begin assert (select count(*) from public.support_tickets) = 0, 'others cannot see the ticket'; end $$;
select pg_temp.expect_error($$insert into public.support_messages (ticket_id, body) values ('96000000-0000-0000-0000-000000000f01', 'snoop')$$, 'other user replies');
select pg_temp.act_as('96000000-0000-0000-0000-0000000000a1');
do $$ begin assert (select count(*) from public.support_tickets) = 1, 'staff sees ticket'; end $$;
insert into public.support_messages (ticket_id, body, is_staff) values ('96000000-0000-0000-0000-000000000f01', 'Reissued', true);
do $$ begin assert (select status from public.support_tickets) = 'waiting', 'staff reply waits on user'; end $$;
update public.support_tickets set status = 'resolved';
select pg_temp.act_as('96000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert (select count(*) from public.notifications where type = 'support_reply') = 1, 'user notified of reply';
  assert (select status from public.support_tickets) = 'resolved', 'user sees resolved';
end $$;
reset role;
