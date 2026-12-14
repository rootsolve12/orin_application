-- Career Bridge: only organizers post; students apply once; only posters move status.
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
  ('93000000-0000-0000-0000-0000000000a1', 'org@k.test'),
  ('93000000-0000-0000-0000-0000000000b1', 'st@k.test');
update public.profiles set role = 'organizer' where id = '93000000-0000-0000-0000-0000000000a1';

select pg_temp.act_as('93000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$insert into public.opportunities (title, company) values ('Intern', 'Acme')$$, 'student posts a role');

select pg_temp.act_as('93000000-0000-0000-0000-0000000000a1');
insert into public.opportunities (id, title, company, skills) values ('93000000-0000-0000-0000-0000000000f1', 'ML Intern', 'Acme', '{python}');

select pg_temp.act_as('93000000-0000-0000-0000-0000000000b1');
do $$ begin assert (select count(*) from public.opportunities) = 1, 'student sees open role'; end $$;
insert into public.applications (opportunity_id) values ('93000000-0000-0000-0000-0000000000f1');
select pg_temp.expect_error($$insert into public.applications (opportunity_id) values ('93000000-0000-0000-0000-0000000000f1')$$, 'apply twice');
select pg_temp.expect_error($$update public.applications set status = 'offered'$$, 'student self-promotes');
do $$ begin assert (select status from public.applications) = 'applied', 'status unchanged'; end $$;

select pg_temp.act_as('93000000-0000-0000-0000-0000000000a1');
update public.applications set status = 'interview';
do $$ begin assert (select status from public.applications) = 'interview', 'poster moves status'; end $$;

select pg_temp.act_as('93000000-0000-0000-0000-0000000000b1');
update public.applications set status = 'withdrawn';
do $$ begin assert (select status from public.applications) = 'withdrawn', 'student withdraws'; end $$;
reset role;
