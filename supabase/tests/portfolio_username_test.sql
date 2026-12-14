-- Portfolio usernames and per-event details (migration 39).
\set ON_ERROR_STOP 1

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

reset role;
insert into public.colleges (id, name, slug) values ('81000000-0000-0000-0000-000000000001', 'Handle College', 'handle-college');
insert into auth.users (id, email) values
  ('81000000-0000-0000-0000-0000000000a1', 'org@h.test'),
  ('81000000-0000-0000-0000-0000000000b1', 'hitesh@h.test'),
  ('81000000-0000-0000-0000-0000000000b2', 'other@h.test');
update public.profiles set full_name = 'Hitesh Roy', college_id = '81000000-0000-0000-0000-000000000001'
 where id = '81000000-0000-0000-0000-0000000000b1';
insert into public.events (id, college_id, created_by, title, status) values
  ('81000000-0000-0000-0000-0000000000e1', '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-0000000000a1', 'Sprint', 'completed');
insert into public.registrations (event_id, user_id, status) values
  ('81000000-0000-0000-0000-0000000000e1', '81000000-0000-0000-0000-0000000000b1', 'approved');

select pg_temp.act_as('81000000-0000-0000-0000-0000000000b1');
insert into public.portfolio_settings (user_id, visibility, username) values ('81000000-0000-0000-0000-0000000000b1', 'public', 'hitesh-roy');
insert into public.portfolio_items (user_id, event_id, summary, link, image_url)
values ('81000000-0000-0000-0000-0000000000b1', '81000000-0000-0000-0000-0000000000e1', 'A campus bus tracker', 'https://github.com/example/bus', 'https://x.supabase.co/a.jpg');

do $$ begin
  begin
    update public.portfolio_settings set username = 'Bad Name';
    assert false, 'usernames must be lower-case letters, digits and single dashes';
  exception when check_violation then null;
  end;
  begin
    update public.portfolio_items set link = 'javascript:alert(1)';
    assert false, 'links must be http or https';
  exception when check_violation then null;
  end;
end $$;

-- Signed-out visitors resolve the username and see the details
select pg_temp.act_as(null);
do $$ declare p jsonb;
begin
  assert public.portfolio_user_by_username(' Hitesh-Roy ') = '81000000-0000-0000-0000-0000000000b1', 'usernames resolve, case and spaces ignored';
  assert public.portfolio_user_by_username('nobody') is null, 'unknown usernames resolve to nothing';
  p := public.public_portfolio('81000000-0000-0000-0000-0000000000b1');
  assert p->'settings'->>'username' = 'hitesh-roy', 'username is returned for redirects';
  assert p->'events'->0->>'summary' = 'A campus bus tracker', 'event description shown';
  assert p->'events'->0->>'link' = 'https://github.com/example/bus', 'project link shown';
end $$;

-- Usernames are unique, and nobody else can read or edit my details
select pg_temp.act_as('81000000-0000-0000-0000-0000000000b2');
do $$ begin
  begin
    insert into public.portfolio_settings (user_id, username) values ('81000000-0000-0000-0000-0000000000b2', 'hitesh-roy');
    assert false, 'usernames are unique';
  exception when unique_violation then null;
  end;
  assert not exists (select 1 from public.portfolio_items), 'details are private to edit';
  update public.portfolio_items set summary = 'hacked';
  assert not found, 'cannot change someone else''s details';
end $$;
\echo 'portfolio_username_test passed'
