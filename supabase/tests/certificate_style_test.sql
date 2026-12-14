-- Only organizers set a certificate style; it is readable by anyone once certificates exist.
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
insert into public.colleges (id, name, slug) values ('96000000-0000-0000-0000-000000000001', 'Style College', 'style-college');
insert into auth.users (id, email) values
  ('96000000-0000-0000-0000-0000000000a1', 'org@s.test'),
  ('96000000-0000-0000-0000-0000000000b1', 'st@s.test'),
  ('96000000-0000-0000-0000-0000000000c1', 'out@s.test');
insert into public.events (id, college_id, created_by, title, status) values
  ('96000000-0000-0000-0000-0000000000e1', '96000000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-0000000000a1', 'Style Hack', 'completed');

select pg_temp.act_as('96000000-0000-0000-0000-0000000000c1');
select pg_temp.expect_error($$insert into public.event_certificate_style (event_id, accent) values ('96000000-0000-0000-0000-0000000000e1', 'iris')$$, 'outsider sets style');

select pg_temp.act_as('96000000-0000-0000-0000-0000000000a1');
insert into public.event_certificate_style (event_id, signatory_name, signatory_title, accent, note)
values ('96000000-0000-0000-0000-0000000000e1', 'Dr A Rao', 'Dean of Students', 'teal', 'Awarded with thanks');
select pg_temp.expect_error($$insert into public.event_certificate_style (event_id, accent) values ('96000000-0000-0000-0000-0000000000e1', 'neon')$$, 'unknown accent');

reset role;
insert into public.certificates (event_id, user_id, kind, title, verification_code)
values ('96000000-0000-0000-0000-0000000000e1', '96000000-0000-0000-0000-0000000000b1', 'participation', 'Participant', 'STYLE001');

select pg_temp.act_as(null);
do $$ begin
  assert (select accent from public.certificate_style('96000000-0000-0000-0000-0000000000e1')) = 'teal', 'public can read the style';
  assert (select signatory_name from public.certificate_style('96000000-0000-0000-0000-0000000000e1')) = 'Dr A Rao', 'signatory visible';
end $$;
do $$ begin
  assert (select count(*) from public.event_certificate_style) = 0, 'anon sees no rows in the table';
end $$;
