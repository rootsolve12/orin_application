-- Two live events: one in person, one online.
-- Each has every part of an event page (banner, gallery, tracks, rewards, rules, schedule, FAQs,
-- contacts, rounds, scoring rubrics and announcements), and the online one has a timed quiz.
-- Run it once in the Supabase SQL editor, as the project owner.
-- Safe to run again: it updates these two events in place and moves their dates forward to "now".
-- To take them off, run supabase/seed/remove_live_events.sql.
do $$
declare
  v_college uuid;
  v_owner uuid;
  v_base constant text := 'https://orin.orinapp.workers.dev/events/';
  e_offline constant uuid := 'd0000000-0000-4000-8000-000000000001';
  e_online constant uuid := 'd0000000-0000-4000-8000-000000000002';
begin
  -- The owner is the earliest organizer or college admin who belongs to an active college.
  -- The events go to that person's college.
  select p.id, p.college_id into v_owner, v_college
    from public.profiles p
    join public.colleges c on c.id = p.college_id and c.status = 'active'
   where p.role in ('organizer', 'college_admin')
   order by p.created_at limit 1;
  if v_owner is null then
    raise exception 'No organizer or college admin with an active college was found to own these events.';
  end if;

  -- ------------------------------------------------------------------ In person
  insert into public.events (
    id, college_id, created_by, title, summary, category, mode, venue, banner_url,
    starts_at, ends_at, registration_opens_at, registration_closes_at,
    team_min, team_max, capacity, status, about_text, theme_tracks, details, gallery, contacts, rewards,
    about_host, skills, published_at
  ) values (
    e_offline, v_college, v_owner,
    'Winter Build Day 2026',
    'A two-day, in-person build sprint: pitch an idea, ship a prototype, demo it live.',
    'Hackathon', 'offline', 'Innovation Lab, Block B',
    v_base || 'build-day-banner.png',
    now() - interval '20 hours', now() + interval '28 hours',
    now() - interval '10 days', now() - interval '21 hours',
    2, 4, 120, 'in_progress',
    E'## About this event\n\nWinter Build Day is a two-day, in-person sprint. Teams of two to four pick a track, turn an idea into a working prototype, and demo it to evaluators on the second afternoon.\n\n### What you will do\n- Pitch a one-page idea in Round 1\n- Build and submit a prototype in Round 2\n- Present it live to the evaluators in Round 3',
    jsonb_build_array(
      jsonb_build_object('title', 'Campus life', 'description', 'Tools that make daily life on campus easier: timetables, canteens, lost and found, travel.'),
      jsonb_build_object('title', 'Learning tools', 'description', 'Help classmates study, revise or collaborate better.'),
      jsonb_build_object('title', 'Open track', 'description', 'Anything useful you can finish and demo in two days.')),
    jsonb_build_object(
      'eligibility', E'Open to students of the host college.\nTeams of 2 to 4. Each person joins one team only.',
      'rules', E'1. Work must be started during the event.\n2. Open-source libraries and public APIs are allowed; name them in your submission.\n3. Every team member must be present for the final demo.\n4. Evaluators score blind: your submission shows a label, not your team name.',
      'schedule', E'**Day 1**\n- 09:00 Check-in at the Innovation Lab\n- 10:00 Kick-off and track briefing\n- 11:00 Build starts\n- 20:00 Round 1 ideas close\n\n**Day 2**\n- 12:00 Round 2 prototypes close\n- 14:00 Round 3 live demos\n- 17:00 Results and certificates',
      'faqs', jsonb_build_array(
        jsonb_build_object('question', 'Do I need a team before I register?', 'answer', 'No. Register alone and the organizers can help you find a team, or create a team and share its join code.'),
        jsonb_build_object('question', 'What should I bring?', 'answer', 'Your laptop, charger and college ID. Power strips and Wi-Fi are provided.'),
        jsonb_build_object('question', 'Is there an entry fee?', 'answer', 'No. This event is free.'))),
    jsonb_build_array(
      jsonb_build_object('url', v_base || 'build-day-gallery-1.png'),
      jsonb_build_object('url', v_base || 'build-day-gallery-2.png')),
    jsonb_build_array(jsonb_build_object('name', 'Orin event desk', 'email', 'team.orin.support@gmail.com')),
    jsonb_build_array(
      jsonb_build_object('title', 'Winner', 'description', 'Certificate of achievement and a spot on the showcase wall.'),
      jsonb_build_object('title', 'Runner-up', 'description', 'Certificate of achievement.'),
      jsonb_build_object('title', 'Everyone who submits', 'description', 'Certificate of participation.')),
    'Hosted by the college innovation cell.',
    array['Prototyping', 'Teamwork', 'Presentation', 'React'],
    now() - interval '10 days'
  )
  on conflict (id) do update set
    title = excluded.title, summary = excluded.summary, category = excluded.category, mode = excluded.mode, venue = excluded.venue,
    banner_url = excluded.banner_url, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    registration_opens_at = excluded.registration_opens_at, registration_closes_at = excluded.registration_closes_at,
    team_min = excluded.team_min, team_max = excluded.team_max, capacity = excluded.capacity, status = excluded.status,
    about_text = excluded.about_text, theme_tracks = excluded.theme_tracks, details = excluded.details, gallery = excluded.gallery,
    contacts = excluded.contacts, rewards = excluded.rewards, about_host = excluded.about_host, skills = excluded.skills;

  insert into public.rounds (id, event_id, name, type, starts_at, ends_at, instructions, cutoff, position, rubric) values
    ('d0000000-0000-4000-8000-0000000000a1', e_offline, 'Round 1 · Idea pitch', 'submission',
      now() - interval '20 hours', now() - interval '4 hours',
      'Write a one-page pitch: the problem, who it helps, and how you will build it in two days.', 40, 1,
      jsonb_build_array(jsonb_build_object('name', 'Problem clarity', 'max', 10), jsonb_build_object('name', 'Usefulness', 'max', 10))),
    ('d0000000-0000-4000-8000-0000000000a2', e_offline, 'Round 2 · Prototype', 'submission',
      now() - interval '4 hours', now() + interval '12 hours',
      'Submit a link to your repository or a short demo, plus a few lines on what works so far.', 20, 2,
      jsonb_build_array(jsonb_build_object('name', 'Idea', 'max', 10), jsonb_build_object('name', 'Build quality', 'max', 20), jsonb_build_object('name', 'Polish', 'max', 10))),
    ('d0000000-0000-4000-8000-0000000000a3', e_offline, 'Round 3 · Live demo', 'presentation',
      now() + interval '14 hours', now() + interval '20 hours',
      'Five minutes to demo, three minutes of questions. Bring your laptop to the Innovation Lab.', 10, 3,
      jsonb_build_array(jsonb_build_object('name', 'Demo', 'max', 20), jsonb_build_object('name', 'Impact', 'max', 10), jsonb_build_object('name', 'Answers to questions', 'max', 10)))
  on conflict (id) do update set
    name = excluded.name, type = excluded.type, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    instructions = excluded.instructions, cutoff = excluded.cutoff, rubric = excluded.rubric;

  insert into public.announcements (id, event_id, author_id, title, body) values
    ('d0000000-0000-4000-8000-0000000000b1', e_offline, v_owner, 'Kick-off is done, build is on',
      'Tracks were announced at 10:00. Round 2 closes tomorrow at noon. Ask the event desk if you are stuck.'),
    ('d0000000-0000-4000-8000-0000000000b2', e_offline, v_owner, 'Lunch and power strips',
      'Lunch is at 13:30 in the canteen. Extra power strips are at the Innovation Lab entrance.')
  on conflict (id) do update set title = excluded.title, body = excluded.body;

  -- ------------------------------------------------------------------ Online
  insert into public.events (
    id, college_id, created_by, title, summary, category, mode, venue, banner_url,
    starts_at, ends_at, registration_opens_at, registration_closes_at,
    team_min, team_max, capacity, status, about_text, theme_tracks, details, gallery, contacts, rewards,
    about_host, skills, published_at
  ) values (
    e_online, v_college, v_owner,
    'Code & Quiz Sprint 2026',
    'A fully online weekend sprint: a timed quiz, then a small project you build from home.',
    'Competition', 'online', 'Online · join link is shared in the event announcements',
    v_base || 'sprint-banner.png',
    now() - interval '6 hours', now() + interval '42 hours',
    now() - interval '7 days', now() - interval '7 hours',
    1, 2, 500, 'in_progress',
    E'## About this event\n\nCode & Quiz Sprint is fully online. Start with a 20-minute quiz on programming basics, then build a small project of your own and submit a link.\n\n### How it runs\n- Round 1 is a timed quiz. The clock starts when you open it.\n- Round 2 is a build: submit a repository or demo link.\n- Round 3 is a short online demo to the evaluators.',
    jsonb_build_array(
      jsonb_build_object('title', 'Web', 'description', 'A small website or web app that runs in the browser.'),
      jsonb_build_object('title', 'Data', 'description', 'A notebook or script that finds something interesting in a public dataset.'),
      jsonb_build_object('title', 'Tools', 'description', 'A command-line or desktop tool that saves someone time.')),
    jsonb_build_object(
      'eligibility', E'Open to all students on Orin.\nSolo or teams of two.',
      'rules', E'1. The quiz is individual and timed. Opening it starts your clock.\n2. Your project must be started after the quiz opens.\n3. Credit any libraries, datasets or tutorials you use.\n4. Evaluators score blind: your submission shows a label, not your name.',
      'schedule', E'**Day 1**\n- Round 1 quiz opens at the start and stays open for 24 hours\n\n**Day 2**\n- Round 2 build opens when the quiz closes\n\n**Day 3**\n- Round 3 online demos\n- Results and certificates',
      'faqs', jsonb_build_array(
        jsonb_build_object('question', 'Can I retake the quiz?', 'answer', 'No. Each person gets one attempt of 20 minutes.'),
        jsonb_build_object('question', 'How are online demos held?', 'answer', 'The organizers post the call link in the event announcements before Round 3.'),
        jsonb_build_object('question', 'Is there an entry fee?', 'answer', 'No. This event is free.'))),
    jsonb_build_array(
      jsonb_build_object('url', v_base || 'sprint-gallery-1.png'),
      jsonb_build_object('url', v_base || 'sprint-gallery-2.png')),
    jsonb_build_array(jsonb_build_object('name', 'Orin event desk', 'email', 'team.orin.support@gmail.com')),
    jsonb_build_array(
      jsonb_build_object('title', 'Top scorer', 'description', 'Certificate of achievement.'),
      jsonb_build_object('title', 'Best project', 'description', 'Certificate of achievement and a spot on the showcase wall.'),
      jsonb_build_object('title', 'Everyone who submits', 'description', 'Certificate of participation.')),
    'Hosted by the college innovation cell.',
    array['Python', 'SQL', 'Problem solving', 'Git'],
    now() - interval '7 days'
  )
  on conflict (id) do update set
    title = excluded.title, summary = excluded.summary, category = excluded.category, mode = excluded.mode, venue = excluded.venue,
    banner_url = excluded.banner_url, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    registration_opens_at = excluded.registration_opens_at, registration_closes_at = excluded.registration_closes_at,
    team_min = excluded.team_min, team_max = excluded.team_max, capacity = excluded.capacity, status = excluded.status,
    about_text = excluded.about_text, theme_tracks = excluded.theme_tracks, details = excluded.details, gallery = excluded.gallery,
    contacts = excluded.contacts, rewards = excluded.rewards, about_host = excluded.about_host, skills = excluded.skills;

  insert into public.rounds (id, event_id, name, type, starts_at, ends_at, instructions, cutoff, position, quiz_minutes, rubric) values
    ('d0000000-0000-4000-8000-0000000000c1', e_online, 'Round 1 · Quiz', 'quiz',
      now() - interval '6 hours', now() + interval '18 hours',
      'Five questions, 20 minutes. Your clock starts when you open the quiz and you get one attempt.', null, 1, 20, '[]'::jsonb),
    ('d0000000-0000-4000-8000-0000000000c2', e_online, 'Round 2 · Build', 'submission',
      now() + interval '18 hours', now() + interval '36 hours',
      'Build a small project in one of the three tracks. Submit a repository or demo link and a short note.', 50, 2, null,
      jsonb_build_array(jsonb_build_object('name', 'Idea', 'max', 10), jsonb_build_object('name', 'Build quality', 'max', 20), jsonb_build_object('name', 'Polish', 'max', 10))),
    ('d0000000-0000-4000-8000-0000000000c3', e_online, 'Round 3 · Online demo', 'presentation',
      now() + interval '36 hours', now() + interval '41 hours',
      'Three minutes to demo on the call, two minutes of questions. The link is in the announcements.', 10, 3, null,
      jsonb_build_array(jsonb_build_object('name', 'Demo', 'max', 20), jsonb_build_object('name', 'Clarity', 'max', 10)))
  on conflict (id) do update set
    name = excluded.name, type = excluded.type, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    instructions = excluded.instructions, cutoff = excluded.cutoff, quiz_minutes = excluded.quiz_minutes, rubric = excluded.rubric;

  insert into public.quiz_questions (id, round_id, position, prompt, options, correct_index, marks) values
    ('d0000000-0000-4000-8000-0000000000d1', 'd0000000-0000-4000-8000-0000000000c1', 1,
      'Which HTTP status code means the page was not found?', jsonb_build_array('200', '301', '404', '500'), 2, 2),
    ('d0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-4000-8000-0000000000c1', 2,
      'Which data structure removes items in first-in, first-out order?', jsonb_build_array('Stack', 'Queue', 'Tree', 'Set'), 1, 2),
    ('d0000000-0000-4000-8000-0000000000d3', 'd0000000-0000-4000-8000-0000000000c1', 3,
      'What is the time complexity of binary search on a sorted array of n items?', jsonb_build_array('O(1)', 'O(log n)', 'O(n)', 'O(n log n)'), 1, 2),
    ('d0000000-0000-4000-8000-0000000000d4', 'd0000000-0000-4000-8000-0000000000c1', 4,
      'Which Git command copies a remote repository to your machine?', jsonb_build_array('git commit', 'git push', 'git clone', 'git merge'), 2, 2),
    ('d0000000-0000-4000-8000-0000000000d5', 'd0000000-0000-4000-8000-0000000000c1', 5,
      'In SQL, what does a JOIN do?', jsonb_build_array('Deletes duplicate rows', 'Combines rows from two tables using a related column', 'Sorts the result', 'Creates a new database'), 1, 2)
  on conflict (id) do update set prompt = excluded.prompt, options = excluded.options, correct_index = excluded.correct_index, marks = excluded.marks;

  insert into public.announcements (id, event_id, author_id, title, body) values
    ('d0000000-0000-4000-8000-0000000000e1', e_online, v_owner, 'The quiz is open',
      'Round 1 is open for the next 18 hours. You get one 20-minute attempt, and the clock starts when you open it.'),
    ('d0000000-0000-4000-8000-0000000000e2', e_online, v_owner, 'Build tracks',
      'Pick Web, Data or Tools for Round 2. Credit any libraries or datasets you use.')
  on conflict (id) do update set title = excluded.title, body = excluded.body;
end $$;
