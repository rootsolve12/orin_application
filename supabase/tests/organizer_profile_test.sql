-- Public organizer profile: counts public events only and hides non-organizers.
\set ON_ERROR_STOP 1

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

reset role;
insert into public.colleges (id, name, slug, city) values ('70000000-0000-0000-0000-000000000001', 'Profile College', 'profile-college', 'Pune');
insert into auth.users (id, email) values
  ('70000000-0000-0000-0000-0000000000a1', 'org@p.test'),
  ('70000000-0000-0000-0000-0000000000b1', 'stu@p.test'),
  ('70000000-0000-0000-0000-0000000000b2', 'stu2@p.test');
update public.profiles set role = 'organizer', full_name = 'Arjun Rao', college_id = '70000000-0000-0000-0000-000000000001'
 where id = '70000000-0000-0000-0000-0000000000a1';
insert into public.organizer_requests (user_id, college_id, club_name, status, reviewed_at)
values ('70000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-000000000001', 'Coding Club', 'approved', '2026-03-01');
insert into public.events (id, college_id, created_by, title, status, category) values
  ('70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-0000000000a1', 'Open Hack', 'published', 'Hackathon'),
  ('70000000-0000-0000-0000-0000000000e2', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-0000000000a1', 'Old Talk', 'completed', 'Workshop'),
  ('70000000-0000-0000-0000-0000000000e3', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-0000000000a1', 'Hidden Draft', 'draft', 'Secret');
insert into public.registrations (event_id, user_id, status) values
  ('70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-0000000000b1', 'approved'),
  ('70000000-0000-0000-0000-0000000000e2', '70000000-0000-0000-0000-0000000000b1', 'approved'),
  ('70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-0000000000b2', 'pending'),
  ('70000000-0000-0000-0000-0000000000e3', '70000000-0000-0000-0000-0000000000b2', 'approved');
insert into public.certificates (event_id, user_id, title) values
  ('70000000-0000-0000-0000-0000000000e2', '70000000-0000-0000-0000-0000000000b1', 'Participation');

select pg_temp.act_as(null);
do $$
declare p jsonb := public.organizer_profile('70000000-0000-0000-0000-0000000000a1');
begin
  if p->>'club_name' <> 'Coding Club' then raise exception 'FAIL: club name %', p->>'club_name'; end if;
  if (p->>'events_hosted')::int <> 2 then raise exception 'FAIL: drafts must not count: %', p->>'events_hosted'; end if;
  if (p->>'participants')::int <> 2 then raise exception 'FAIL: only approved registrations on public events: %', p->>'participants'; end if;
  if (p->>'certificates_issued')::int <> 1 then raise exception 'FAIL: certificates %', p->>'certificates_issued'; end if;
  if p->'categories' ? 'Secret' then raise exception 'FAIL: draft category leaked'; end if;
  if p->>'college_city' <> 'Pune' then raise exception 'FAIL: college'; end if;
  if public.organizer_profile('70000000-0000-0000-0000-0000000000b1') is not null then
    raise exception 'FAIL: a student has no organizer profile';
  end if;
end $$;
\echo 'organizer_profile_test passed'
