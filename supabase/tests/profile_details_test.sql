-- Sign-up details are private to the person, their college admins and platform admins.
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
  ('96100000-0000-0000-0000-000000000001', 'Detail College', 'detail-college'),
  ('96100000-0000-0000-0000-000000000002', 'Other Detail College', 'other-detail-college');
insert into auth.users (id, email) values
  ('96100000-0000-0000-0000-0000000000a1', 'stu@d.test'),
  ('96100000-0000-0000-0000-0000000000a2', 'peer@d.test'),
  ('96100000-0000-0000-0000-0000000000b1', 'admin@d.test'),
  ('96100000-0000-0000-0000-0000000000b2', 'otheradmin@d.test'),
  ('96100000-0000-0000-0000-0000000000c1', 'root@d.test');
update public.profiles set college_id = '96100000-0000-0000-0000-000000000001' where id in ('96100000-0000-0000-0000-0000000000a1', '96100000-0000-0000-0000-0000000000a2');
update public.profiles set role = 'college_admin', college_id = '96100000-0000-0000-0000-000000000001' where id = '96100000-0000-0000-0000-0000000000b1';
update public.profiles set role = 'college_admin', college_id = '96100000-0000-0000-0000-000000000002' where id = '96100000-0000-0000-0000-0000000000b2';
update public.profiles set role = 'super_admin' where id = '96100000-0000-0000-0000-0000000000c1';

select pg_temp.act_as('96100000-0000-0000-0000-0000000000a1');
insert into public.profile_details (phone, roll_number, course, graduation_year, city, interests)
  values ('+91 98765 43210', 'CS21B045', 'B.Tech Computer Science', 2027, 'Chennai', '{web,ai}');
select pg_temp.expect_error($$insert into public.profile_details (user_id, city) values ('96100000-0000-0000-0000-0000000000a2', 'Elsewhere')$$, 'details for someone else');
select pg_temp.expect_error($$update public.profile_details set phone = 'call me' where user_id = '96100000-0000-0000-0000-0000000000a1'$$, 'bad phone');
select pg_temp.expect_error($$update public.profile_details set github_url = 'http://insecure.example' where user_id = '96100000-0000-0000-0000-0000000000a1'$$, 'non-https link');
update public.profile_details set city = 'Madurai' where user_id = '96100000-0000-0000-0000-0000000000a1';
do $$ begin
  if (select count(*) from public.profile_details) <> 1 then raise exception 'FAIL: owner cannot read own details'; end if;
  if (select city from public.profile_details) <> 'Madurai' then raise exception 'FAIL: owner update lost'; end if;
end $$;

-- A classmate, another college's admin and anonymous visitors see nothing.
select pg_temp.act_as('96100000-0000-0000-0000-0000000000a2');
do $$ begin if (select count(*) from public.profile_details) <> 0 then raise exception 'FAIL: peer read details'; end if; end $$;
select pg_temp.act_as('96100000-0000-0000-0000-0000000000b2');
do $$ begin if (select count(*) from public.profile_details) <> 0 then raise exception 'FAIL: other college admin read details'; end if; end $$;
select pg_temp.act_as(null);
do $$
declare n integer;
begin
  begin
    select count(*) into n from public.profile_details;
  exception when others then n := 0;
  end;
  if n <> 0 then raise exception 'FAIL: anon read details'; end if;
end $$;

-- Their own college admin and a platform admin can read them but not change them.
select pg_temp.act_as('96100000-0000-0000-0000-0000000000b1');
do $$ begin if (select count(*) from public.profile_details) <> 1 then raise exception 'FAIL: own college admin cannot read'; end if; end $$;
update public.profile_details set city = 'Hacked';
do $$ begin if (select city from public.profile_details) <> 'Madurai' then raise exception 'FAIL: admin edited details'; end if; end $$;
select pg_temp.act_as('96100000-0000-0000-0000-0000000000c1');
do $$ begin if (select count(*) from public.profile_details) <> 1 then raise exception 'FAIL: platform admin cannot read'; end if; end $$;

-- The export includes them, and deleting the account removes them.
select pg_temp.act_as('96100000-0000-0000-0000-0000000000a1');
do $$ begin
  if (public.export_my_data() -> 'profile_details' ->> 'roll_number') <> 'CS21B045' then raise exception 'FAIL: export lacks details'; end if;
end $$;
