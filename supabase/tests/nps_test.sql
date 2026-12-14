-- The NPS survey: answers and dismissals follow the timing rules, stay private, and the admin view is for super admins only.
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
insert into auth.users (id, email) values
  ('9b000000-0000-0000-0000-0000000000a1', 'root@n.test'),
  ('9b000000-0000-0000-0000-0000000000b1', 'one@n.test'),
  ('9b000000-0000-0000-0000-0000000000b2', 'two@n.test'),
  ('9b000000-0000-0000-0000-0000000000b3', 'three@n.test');
update public.profiles set role = 'super_admin' where id = '9b000000-0000-0000-0000-0000000000a1';

-- A new person can be asked
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b1');
do $$ begin assert public.nps_can_ask(), 'fresh account can be asked'; end $$;

-- Scores outside 0 to 10 and long reasons are refused
select pg_temp.expect_error($$select public.nps_submit(11, null)$$, 'score 11');
select pg_temp.expect_error($$select public.nps_submit(-1, null)$$, 'score -1');
select pg_temp.expect_error($$select public.nps_submit(8, repeat('x', 501))$$, 'long reason');

-- The browser cannot write the table directly
select pg_temp.expect_error($$insert into public.nps_responses (user_id, score) values (auth.uid(), 10)$$, 'direct insert');

-- An answer is stored once, then the card stops for 90 days
select public.nps_submit(9, 'Easy to find events');
do $$ begin
  assert (select count(*) from public.nps_responses where user_id = auth.uid()) = 1, 'answer stored';
  assert not public.nps_can_ask(), 'no second ask after an answer';
end $$;
select pg_temp.expect_error($$select public.nps_submit(3, null)$$, 'second answer inside 90 days');

-- 90 days later they can answer again
reset role;
update public.nps_responses set created_at = now() - interval '91 days' where user_id = '9b000000-0000-0000-0000-0000000000b1';
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b1');
do $$ begin assert public.nps_can_ask(), 'asked again after 90 days'; end $$;

-- Dismissing hides the card for 30 days, and three dismissals stop it for good
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b2');
select public.nps_dismiss();
do $$ begin assert not public.nps_can_ask(), 'hidden right after a dismissal'; end $$;
reset role;
update public.nps_prompt_state set last_dismissed_at = now() - interval '31 days' where user_id = '9b000000-0000-0000-0000-0000000000b2';
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b2');
do $$ begin assert public.nps_can_ask(), 'back after 30 days'; end $$;
select public.nps_dismiss();
reset role;
update public.nps_prompt_state set last_dismissed_at = now() - interval '31 days' where user_id = '9b000000-0000-0000-0000-0000000000b2';
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b2');
select public.nps_dismiss();
reset role;
update public.nps_prompt_state set last_dismissed_at = now() - interval '31 days' where user_id = '9b000000-0000-0000-0000-0000000000b2';
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b2');
do $$ begin assert not public.nps_can_ask(), 'never asked after 3 dismissals'; end $$;

-- Answers are private to their owner
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b3');
select public.nps_submit(2, 'Hard to register');
do $$ begin
  assert (select count(*) from public.nps_responses) = 1, 'a person sees only their own answer';
end $$;
select pg_temp.act_as(null);
select pg_temp.expect_error($$select public.nps_submit(5, null)$$, 'anon submit');
select pg_temp.expect_error($$select public.admin_nps_summary()$$, 'anon summary');

-- Only a super admin reads the summary
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b3');
select pg_temp.expect_error($$select public.admin_nps_summary()$$, 'student summary');
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000a1');
do $$
declare s jsonb := public.admin_nps_summary();
begin
  assert (s ->> 'total')::int = 2, 'two answers in total';
  assert (s ->> 'promoters')::int = 1, 'one promoter';
  assert (s ->> 'detractors')::int = 1, 'one detractor';
  assert (s ->> 'nps')::int = 0, 'nps is 0 with one promoter and one detractor';
  assert jsonb_array_length(s -> 'comments') = 2, 'both comments listed';
end $$;

-- Export includes the answer and deletion removes it
select pg_temp.act_as('9b000000-0000-0000-0000-0000000000b3');
do $$ begin
  assert jsonb_array_length(public.export_my_data() -> 'nps_responses') = 1, 'export includes the survey answer';
end $$;
select public.delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from public.nps_responses where user_id = '9b000000-0000-0000-0000-0000000000b3'), 'answer gone with the account';
end $$;
