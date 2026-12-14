-- Campus Circles: members post, outsiders can't, moderators moderate.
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
  ('91000000-0000-0000-0000-0000000000a1', 'mod@c.test'),
  ('91000000-0000-0000-0000-0000000000a2', 'member@c.test'),
  ('91000000-0000-0000-0000-0000000000a3', 'out@c.test');

select pg_temp.act_as('91000000-0000-0000-0000-0000000000a1');
insert into public.circles (id, name) values ('91000000-0000-0000-0000-0000000000c1', 'Climate Tech Builders');
do $$ begin
  assert public.is_circle_moderator('91000000-0000-0000-0000-0000000000c1'), 'creator moderates';
end $$;
insert into public.circle_posts (id, circle_id, title, body, kind)
values ('91000000-0000-0000-0000-0000000000f1', '91000000-0000-0000-0000-0000000000c1', 'Rainfall datasets?', 'Any source?', 'question');

select pg_temp.act_as('91000000-0000-0000-0000-0000000000a3');
select pg_temp.expect_error($$insert into public.circle_posts (circle_id, title, body) values ('91000000-0000-0000-0000-0000000000c1', 'spam', 'x')$$, 'non-member posts');
select pg_temp.expect_error($$insert into public.circle_replies (post_id, body) values ('91000000-0000-0000-0000-0000000000f1', 'hi')$$, 'non-member replies');
select pg_temp.expect_error($$insert into public.circle_members (circle_id, user_id, is_moderator) values ('91000000-0000-0000-0000-0000000000c1', auth.uid(), true)$$, 'self-promote');
insert into public.circle_members (circle_id) values ('91000000-0000-0000-0000-0000000000c1');
insert into public.circle_replies (post_id, body) values ('91000000-0000-0000-0000-0000000000f1', 'Try IMD');
insert into public.circle_votes (post_id) values ('91000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from public.circle_votes) = 1, 'vote counted';
end $$;
select pg_temp.expect_error($$insert into public.circle_votes (post_id, user_id) values ('91000000-0000-0000-0000-0000000000f1', '91000000-0000-0000-0000-0000000000a1')$$, 'vote as someone else');

-- A plain member cannot delete the moderator's post; the moderator can delete the member's reply
delete from public.circle_posts where id = '91000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert (select count(*) from public.circle_posts) = 1, 'member cannot delete others posts';
end $$;
select pg_temp.act_as('91000000-0000-0000-0000-0000000000a1');
delete from public.circle_replies;
do $$ begin
  assert (select count(*) from public.circle_replies) = 0, 'moderator removes replies';
end $$;
reset role;
