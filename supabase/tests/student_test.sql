-- Behaviour tests for saved lists and notification preferences.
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
insert into public.colleges (id, name, slug) values ('60000000-0000-0000-0000-000000000001', 'List College', 'list-college');
insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-0000000000a1', 'org@l.test'),
  ('60000000-0000-0000-0000-0000000000b1', 'meera@l.test'),
  ('60000000-0000-0000-0000-0000000000b2', 'aarav@l.test');
update public.profiles set role = 'organizer', college_id = '60000000-0000-0000-0000-000000000001'
 where id = '60000000-0000-0000-0000-0000000000a1';
insert into public.events (id, college_id, created_by, title, status, starts_at) values
  ('60000000-0000-0000-0000-0000000000e1', '60000000-0000-0000-0000-000000000001',
   '60000000-0000-0000-0000-0000000000a1', 'Open Event', 'published', now() + interval '5 days'),
  ('60000000-0000-0000-0000-0000000000e2', '60000000-0000-0000-0000-000000000001',
   '60000000-0000-0000-0000-0000000000a1', 'Secret Draft', 'draft', now() + interval '5 days');

-- Lists are private and only hold events the owner can see
select pg_temp.act_as('60000000-0000-0000-0000-0000000000b1');
insert into public.saved_lists (id, user_id, name)
values ('60000000-0000-0000-0000-0000000000c1', '60000000-0000-0000-0000-0000000000b1', 'Summer goals');
insert into public.saved_list_items (list_id, event_id)
values ('60000000-0000-0000-0000-0000000000c1', '60000000-0000-0000-0000-0000000000e1');
select pg_temp.expect_error(
  $$insert into public.saved_list_items (list_id, event_id)
    values ('60000000-0000-0000-0000-0000000000c1', '60000000-0000-0000-0000-0000000000e2')$$, 'saving a hidden draft');
select pg_temp.expect_error(
  $$insert into public.saved_lists (user_id, name) values ('60000000-0000-0000-0000-0000000000b2', 'Not mine')$$,
  'list for someone else');

select pg_temp.act_as('60000000-0000-0000-0000-0000000000b2');
do $$ begin
  assert (select count(*) from public.saved_lists) = 0, 'lists are private';
  assert (select count(*) from public.saved_list_items) = 0, 'list items are private';
end $$;
select pg_temp.expect_error(
  $$insert into public.saved_list_items (list_id, event_id)
    values ('60000000-0000-0000-0000-0000000000c1', '60000000-0000-0000-0000-0000000000e1')$$, 'adding to another''s list');

-- Muting a category stops those notifications; account messages still arrive
select pg_temp.act_as('60000000-0000-0000-0000-0000000000b1');
insert into public.notification_preferences (user_id, muted)
values ('60000000-0000-0000-0000-0000000000b1', array['registration']);
select pg_temp.expect_error(
  $$update public.notification_preferences set muted = array['everything'] where user_id = auth.uid()$$, 'unknown category');

select public.register_solo('60000000-0000-0000-0000-0000000000e1');
reset role;
update public.registrations set status = 'approved' where user_id = '60000000-0000-0000-0000-0000000000b1';
select public.notify('60000000-0000-0000-0000-0000000000b1', 'organizer_approved', 'You are an organizer');
do $$ begin
  assert (select count(*) from public.notifications
           where user_id = '60000000-0000-0000-0000-0000000000b1' and type like 'registration%') = 0, 'muted';
  assert (select count(*) from public.notifications
           where user_id = '60000000-0000-0000-0000-0000000000b1' and type = 'organizer_approved') = 1, 'account always';
end $$;
