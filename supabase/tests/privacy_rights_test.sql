-- Consent is recorded, people can export their data, and deleting an account removes or anonymises it.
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
insert into auth.users (id, email, raw_user_meta_data) values
  ('9c000000-0000-0000-0000-0000000000a1', 'a@p.test', '{"full_name":"Ada","terms_accepted":"true","age_confirmed":"true"}'),
  ('9c000000-0000-0000-0000-0000000000a2', 'b@p.test', '{"full_name":"Bob"}'),
  ('9c000000-0000-0000-0000-0000000000a3', 'c@p.test', '{"full_name":"Cy"}');

do $$ begin
  if (select terms_accepted_at from public.profiles where id = '9c000000-0000-0000-0000-0000000000a1') is null then
    raise exception 'FAIL: consent at sign-up not recorded'; end if;
  if (select terms_accepted_at from public.profiles where id = '9c000000-0000-0000-0000-0000000000a2') is not null then
    raise exception 'FAIL: consent recorded without being given'; end if;
end $$;

select pg_temp.act_as('9c000000-0000-0000-0000-0000000000a2');
select public.accept_terms();
do $$ begin
  if (select terms_accepted_at from public.profiles where id = '9c000000-0000-0000-0000-0000000000a2') is null then
    raise exception 'FAIL: accept_terms did nothing'; end if;
  if (public.export_my_data() -> 'profile' ->> 'full_name') <> 'Bob' then raise exception 'FAIL: export lacks own profile'; end if;
  if (select count(*) from jsonb_object_keys(public.export_my_data())) < 10 then raise exception 'FAIL: export too thin'; end if;
end $$;

select pg_temp.act_as(null);
select pg_temp.expect_error($$select public.export_my_data()$$, 'anon export');
select pg_temp.expect_error($$select public.delete_my_account()$$, 'anon delete');

-- Plain account: removed outright.
select pg_temp.act_as('9c000000-0000-0000-0000-0000000000a2');
do $$ begin if public.delete_my_account() <> 'deleted' then raise exception 'FAIL: plain account not deleted'; end if; end $$;
reset role;
do $$ begin
  if exists (select 1 from auth.users where id = '9c000000-0000-0000-0000-0000000000a2') then raise exception 'FAIL: user row remains'; end if;
  if exists (select 1 from public.profiles where id = '9c000000-0000-0000-0000-0000000000a2') then raise exception 'FAIL: profile remains'; end if;
end $$;

-- Account with content others rely on: anonymised.
insert into public.circles (id, name, created_by) values ('9c000000-0000-0000-0000-000000000c01', 'Privacy circle', '9c000000-0000-0000-0000-0000000000a3');
insert into public.circle_posts (circle_id, author_id, title, body)
  values ('9c000000-0000-0000-0000-000000000c01', '9c000000-0000-0000-0000-0000000000a3', 'Hello there', 'My post');
update public.profiles set headline = 'Private headline', bio = 'Private bio' where id = '9c000000-0000-0000-0000-0000000000a3';

select pg_temp.act_as('9c000000-0000-0000-0000-0000000000a3');
do $$ begin if public.delete_my_account() <> 'anonymised' then raise exception 'FAIL: expected anonymise'; end if; end $$;
reset role;
do $$ begin
  if (select full_name from public.profiles where id = '9c000000-0000-0000-0000-0000000000a3') <> 'Deleted user' then raise exception 'FAIL: name kept'; end if;
  if (select bio from public.profiles where id = '9c000000-0000-0000-0000-0000000000a3') is not null then raise exception 'FAIL: bio kept'; end if;
  if (select email from auth.users where id = '9c000000-0000-0000-0000-0000000000a3') like '%c@p.test%' then raise exception 'FAIL: email kept'; end if;
  if not exists (select 1 from public.circle_posts where author_id = '9c000000-0000-0000-0000-0000000000a3') then raise exception 'FAIL: post vanished'; end if;
end $$;
