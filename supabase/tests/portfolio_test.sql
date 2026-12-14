-- Portfolio visibility, section switches and view counting.
\set ON_ERROR_STOP 1

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

reset role;
insert into public.colleges (id, name, slug) values ('80000000-0000-0000-0000-000000000001', 'Folio College', 'folio-college');
insert into auth.users (id, email) values
  ('80000000-0000-0000-0000-0000000000a1', 'org@f.test'),
  ('80000000-0000-0000-0000-0000000000b1', 'meera@f.test'),
  ('80000000-0000-0000-0000-0000000000b2', 'other@f.test');
update public.profiles set full_name = 'Meera', skills = '{Python,ML}', college_id = '80000000-0000-0000-0000-000000000001'
 where id = '80000000-0000-0000-0000-0000000000b1';
insert into public.events (id, college_id, created_by, title, status) values
  ('80000000-0000-0000-0000-0000000000e1', '80000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-0000000000a1', 'Done Hack', 'completed'),
  ('80000000-0000-0000-0000-0000000000e2', '80000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-0000000000a1', 'Live Hack', 'published');
insert into public.registrations (event_id, user_id, status) values
  ('80000000-0000-0000-0000-0000000000e1', '80000000-0000-0000-0000-0000000000b1', 'approved'),
  ('80000000-0000-0000-0000-0000000000e2', '80000000-0000-0000-0000-0000000000b1', 'approved');
insert into public.certificates (event_id, user_id, kind, title) values
  ('80000000-0000-0000-0000-0000000000e1', '80000000-0000-0000-0000-0000000000b1', 'winner', '1st place');

-- Default: members only
select pg_temp.act_as(null);
do $$ begin
  assert public.public_portfolio('80000000-0000-0000-0000-0000000000b1') is null, 'signed-out visitors cannot see a members portfolio';
end $$;
select pg_temp.act_as('80000000-0000-0000-0000-0000000000b2');
do $$ declare p jsonb := public.public_portfolio('80000000-0000-0000-0000-0000000000b1');
begin
  assert (p->'stats'->>'events')::int = 1, 'only completed events count';
  assert (p->'stats'->>'podiums')::int = 1, 'winner certificates are podiums';
  assert p->'events'->0->'awards' ? '1st place', 'awards listed';
  perform public.record_portfolio_view('80000000-0000-0000-0000-0000000000b1');
  perform public.record_portfolio_view('80000000-0000-0000-0000-0000000000b1');
end $$;

-- Owner tunes the portfolio; own views do not count
select pg_temp.act_as('80000000-0000-0000-0000-0000000000b1');
insert into public.portfolio_settings (user_id, visibility, show_skills, show_certificates)
values ('80000000-0000-0000-0000-0000000000b1', 'public', false, false);
select public.record_portfolio_view('80000000-0000-0000-0000-0000000000b1');
do $$ begin
  assert (select views from public.portfolio_views where user_id = '80000000-0000-0000-0000-0000000000b1') = 2, 'two outside views, own view ignored';
end $$;

select pg_temp.act_as(null);
do $$ declare p jsonb := public.public_portfolio('80000000-0000-0000-0000-0000000000b1');
begin
  assert p is not null, 'public portfolios are visible signed out';
  assert jsonb_array_length(p->'skills') = 0 and jsonb_array_length(p->'certificates') = 0, 'hidden sections stay hidden';
end $$;

-- Others cannot read or write someone else's settings or views
select pg_temp.act_as('80000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert not exists (select 1 from public.portfolio_settings), 'settings are private';
  assert not exists (select 1 from public.portfolio_views), 'view counts are private';
  update public.portfolio_settings set visibility = 'private';
  assert not found, 'cannot change someone else''s settings';
end $$;

select pg_temp.act_as('80000000-0000-0000-0000-0000000000b1');
update public.portfolio_settings set visibility = 'private';
select pg_temp.act_as('80000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert public.public_portfolio('80000000-0000-0000-0000-0000000000b1') is null, 'private hides from members';
end $$;
\echo 'portfolio_test passed'
