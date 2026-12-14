-- Certificate revocation keeps the code verifiable but removes it everywhere else; broadcasts notify participants.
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
insert into public.colleges (id, name, slug) values ('95000000-0000-0000-0000-000000000001', 'Rev College', 'rev-college');
insert into auth.users (id, email) values
  ('95000000-0000-0000-0000-0000000000a1', 'org@r.test'),
  ('95000000-0000-0000-0000-0000000000b1', 'st@r.test'),
  ('95000000-0000-0000-0000-0000000000b2', 'wait@r.test'),
  ('95000000-0000-0000-0000-0000000000c1', 'out@r.test');
insert into public.events (id, college_id, created_by, title, status) values
  ('95000000-0000-0000-0000-0000000000e1', '95000000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-0000000000a1', 'Rev Hack', 'completed');
insert into public.registrations (event_id, user_id, status) values
  ('95000000-0000-0000-0000-0000000000e1', '95000000-0000-0000-0000-0000000000b1', 'approved'),
  ('95000000-0000-0000-0000-0000000000e1', '95000000-0000-0000-0000-0000000000b2', 'waitlisted');
insert into public.certificates (id, event_id, user_id, kind, title, verification_code) values
  ('95000000-0000-0000-0000-000000000c01', '95000000-0000-0000-0000-0000000000e1', '95000000-0000-0000-0000-0000000000b1', 'participation', 'Participant', 'REVCODE1');

select pg_temp.act_as('95000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$select public.revoke_certificate('95000000-0000-0000-0000-000000000c01', 'because')$$, 'outsider revokes');
select pg_temp.expect_error($$select public.broadcast_announcement('95000000-0000-0000-0000-0000000000e1', 'Hi', 'There', true)$$, 'outsider broadcasts');

select pg_temp.act_as('95000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert (select revoked_at from public.verify_certificate('revcode1')) is null, 'active before revoke';
end $$;
select public.revoke_certificate('95000000-0000-0000-0000-000000000c01', 'Issued in error');
do $$ begin
  assert (select count(*) from public.certificates) = 0, 'removed from certificates';
  assert (select revoked_at from public.verify_certificate('REVCODE1')) is not null, 'verify shows revoked';
end $$;
do $$ begin
  assert public.broadcast_announcement('95000000-0000-0000-0000-0000000000e1', 'Fire drill', 'Leave the hall', true) = 2, 'two recipients';
  assert (select count(*) from public.announcements where title like 'URGENT:%') = 1, 'announcement posted';
end $$;

select pg_temp.act_as('95000000-0000-0000-0000-0000000000b1');
do $$ begin
  assert (select count(*) from public.notifications where type = 'broadcast_urgent') = 1, 'participant notified';
  assert (select count(*) from public.notifications where type = 'certificate_revoked') = 1, 'recipient told of revocation';
end $$;
reset role;
