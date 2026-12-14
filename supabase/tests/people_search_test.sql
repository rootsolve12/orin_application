-- People search: who can be found and who cannot.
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
insert into public.colleges (id, name, slug) values ('30000000-0000-0000-0000-000000000001', 'Search College', 'search-college');
insert into auth.users (id, email) values
  ('30000000-0000-0000-0000-0000000000a1', 'a@s.test'),
  ('30000000-0000-0000-0000-0000000000a2', 'b@s.test'),
  ('30000000-0000-0000-0000-0000000000a3', 'c@s.test'),
  ('30000000-0000-0000-0000-0000000000a4', 'd@s.test');
update public.profiles set full_name = 'Asha Rao', headline = 'Robotics builder', skills = '{python,cad}',
  college_id = '30000000-0000-0000-0000-000000000001', onboarded_at = now() where id = '30000000-0000-0000-0000-0000000000a1';
update public.profiles set full_name = 'Asha Private', onboarded_at = now() where id = '30000000-0000-0000-0000-0000000000a2';
update public.profiles set full_name = 'Asha Newbie' where id = '30000000-0000-0000-0000-0000000000a3';
update public.profiles set full_name = 'Searcher', onboarded_at = now() where id = '30000000-0000-0000-0000-0000000000a4';
insert into public.portfolio_settings (user_id, visibility) values ('30000000-0000-0000-0000-0000000000a2', 'private');

select pg_temp.act_as('30000000-0000-0000-0000-0000000000a4');
do $$ begin
  if (select count(*) from public.search_people('asha')) <> 1 then raise exception 'FAIL: expected only the visible, onboarded Asha'; end if;
  if (select count(*) from public.search_people('python')) <> 1 then raise exception 'FAIL: skill search'; end if;
  if (select count(*) from public.search_people('search college')) <> 1 then raise exception 'FAIL: college search'; end if;
  if (select count(*) from public.search_people('a')) <> 0 then raise exception 'FAIL: one letter should return nothing'; end if;
  if (select count(*) from public.search_people('%%')) <> 0 then raise exception 'FAIL: wildcard must not match everything'; end if;
  if (select count(*) from public.search_people('searcher')) <> 0 then raise exception 'FAIL: should not list myself'; end if;
end $$;

select pg_temp.act_as(null);
select pg_temp.expect_error($$select * from public.search_people('asha')$$, 'anon search');
reset role;
select 'people search ok';
