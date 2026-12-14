-- Students record achievements; only their own college admin verifies them.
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
  ('99000000-0000-0000-0000-000000000001', 'Ach College', 'ach-college'),
  ('99000000-0000-0000-0000-000000000002', 'Other Ach College', 'other-ach-college');
insert into auth.users (id, email) values
  ('99000000-0000-0000-0000-0000000000a1', 'admin@a.test'),
  ('99000000-0000-0000-0000-0000000000a2', 'other@a.test'),
  ('99000000-0000-0000-0000-0000000000b1', 'st@a.test'),
  ('99000000-0000-0000-0000-0000000000b2', 'st2@a.test');
update public.profiles set role = 'college_admin', college_id = '99000000-0000-0000-0000-000000000001' where id = '99000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'college_admin', college_id = '99000000-0000-0000-0000-000000000002' where id = '99000000-0000-0000-0000-0000000000a2';
update public.profiles set college_id = '99000000-0000-0000-0000-000000000001' where id in ('99000000-0000-0000-0000-0000000000b1', '99000000-0000-0000-0000-0000000000b2');

select pg_temp.act_as('99000000-0000-0000-0000-0000000000b1');
insert into public.achievements (id, title, kind, issuer, link) values
  ('99000000-0000-0000-0000-000000000f01', 'University rank 3', 'academic', 'Ach College', 'https://example.com/result');
select pg_temp.expect_error($$insert into public.achievements (title, status) values ('Self verified', 'verified')$$, 'insert as verified');
select pg_temp.expect_error($$insert into public.achievements (title, link) values ('Bad link', 'javascript:alert(1)')$$, 'non-http link');
select pg_temp.expect_error($$update public.achievements set status = 'verified' where id = '99000000-0000-0000-0000-000000000f01'$$, 'self verify');
update public.achievements set title = 'University rank 2' where id = '99000000-0000-0000-0000-000000000f01';

-- Another student cannot see it; another college's admin cannot review it.
select pg_temp.act_as('99000000-0000-0000-0000-0000000000b2');
do $$ begin assert (select count(*) from public.achievements) = 0, 'other student sees nothing'; end $$;
select pg_temp.act_as('99000000-0000-0000-0000-0000000000a2');
do $$ begin assert (select count(*) from public.achievements) = 0, 'foreign admin sees nothing'; end $$;
select pg_temp.expect_error($$select public.review_achievement('99000000-0000-0000-0000-000000000f01', true)$$, 'foreign admin reviews');

-- The college admin sees and verifies it.
select pg_temp.act_as('99000000-0000-0000-0000-0000000000a1');
do $$ begin assert (select count(*) from public.achievements) = 1, 'admin sees it'; end $$;
select pg_temp.expect_error($$select public.review_achievement('99000000-0000-0000-0000-000000000f01', false)$$, 'decline without reason');
select public.review_achievement('99000000-0000-0000-0000-000000000f01', true, 'Checked against the results sheet');
select pg_temp.expect_error($$select public.review_achievement('99000000-0000-0000-0000-000000000f01', true)$$, 'review twice');

-- Verified entries are locked for the student and a notification was sent.
select pg_temp.act_as('99000000-0000-0000-0000-0000000000b1');
update public.achievements set title = 'Edited after verification' where id = '99000000-0000-0000-0000-000000000f01';
do $$ begin
  assert (select title from public.achievements where id = '99000000-0000-0000-0000-000000000f01') = 'University rank 2', 'verified entry unchanged';
  assert (select status from public.achievements where id = '99000000-0000-0000-0000-000000000f01') = 'verified', 'verified';
  assert (select count(*) from public.notifications where user_id = '99000000-0000-0000-0000-0000000000b1' and type = 'achievement_verified') = 1, 'student notified';
end $$;

-- A verified achievement appears on the portfolio; pending ones never do.
reset role;
insert into public.achievements (id, user_id, title) values ('99000000-0000-0000-0000-000000000f02', '99000000-0000-0000-0000-0000000000b1', 'Still pending');
insert into public.portfolio_settings (user_id, visibility) values ('99000000-0000-0000-0000-0000000000b1', 'public')
  on conflict (user_id) do update set visibility = 'public';
select pg_temp.act_as(null);
do $$
declare p jsonb := public.public_portfolio('99000000-0000-0000-0000-0000000000b1');
begin
  assert jsonb_array_length(p -> 'achievements') = 1, 'only the verified achievement is public';
  assert p -> 'achievements' -> 0 ->> 'title' = 'University rank 2', 'verified title shown';
end $$;
