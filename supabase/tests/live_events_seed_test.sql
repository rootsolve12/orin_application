-- The live events seed: runs twice without error, leaves two live events (one in person, one online)
-- with every part of an event filled in, a quiz that can be graded, and can be removed cleanly.
\set ON_ERROR_STOP 1

reset role;
insert into public.colleges (name, slug) values ('Test College', 'test-college');
insert into auth.users (id, email) values ('50000000-0000-0000-0000-0000000000a1', 'org@c.test');
update public.profiles set role = 'organizer', college_id = (select id from public.colleges where name = 'Test College')
 where id = '50000000-0000-0000-0000-0000000000a1';

\ir ../seed/live_events.sql
\ir ../seed/live_events.sql

do $$
declare n int;
begin
  select count(*) into n from public.events where id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');
  if n <> 2 then raise exception 'FAIL: expected 2 events, got %', n; end if;

  select count(*) into n from public.events
   where title like '%2026' and status = 'in_progress' and starts_at < now() and ends_at > now();
  if n <> 2 then raise exception 'FAIL: both events should be live now'; end if;

  if (select count(*) from public.events where mode = 'offline' and title like '%2026') <> 1
     or (select count(*) from public.events where mode = 'online' and title like '%2026') <> 1 then
    raise exception 'FAIL: one event should be in person and one online';
  end if;

  select count(*) into n from public.events
   where title like '%2026' and banner_url is not null and coalesce(about_text, '') <> ''
     and jsonb_array_length(theme_tracks) > 0 and jsonb_array_length(rewards) > 0 and jsonb_array_length(gallery) > 0
     and jsonb_array_length(contacts) > 0 and jsonb_array_length(details -> 'faqs') > 0
     and details ? 'rules' and details ? 'schedule' and details ? 'eligibility'
     and coalesce(about_host, '') <> '' and cardinality(skills) > 0;
  if n <> 2 then raise exception 'FAIL: a event is missing a part of its page'; end if;

  if exists (
    select 1 from public.events e where e.title like '%2026'
      and not exists (select 1 from public.rounds r where r.event_id = e.id and r.starts_at <= now() and r.ends_at > now())
  ) then raise exception 'FAIL: each event needs a round that is open now'; end if;

  if (select count(*) from public.quiz_questions) <> 5 then raise exception 'FAIL: the quiz should have 5 questions'; end if;
  if (select count(*) from public.announcements) <> 4 then raise exception 'FAIL: expected 4 announcements'; end if;
end $$;

\ir ../seed/remove_live_events.sql

do $$
begin
  if exists (select 1 from public.events where title like '%2026') or exists (select 1 from public.rounds)
     or exists (select 1 from public.quiz_questions) or exists (select 1 from public.announcements) then
    raise exception 'FAIL: removing the events should remove everything that hangs off them';
  end if;
end $$;
