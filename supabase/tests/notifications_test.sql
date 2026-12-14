-- Behaviour tests for automatic notifications, reminders and certificate verification.
\set ON_ERROR_STOP 1

reset role;
insert into public.colleges (id, name, slug) values ('20000000-0000-0000-0000-000000000001', 'Notify College', 'notify-college');
insert into auth.users (id, email, raw_user_meta_data) values
  ('20000000-0000-0000-0000-0000000000a1', 'org@n.test', '{}'),
  ('20000000-0000-0000-0000-0000000000b1', 's1@n.test', '{"full_name":"Ravi Kumar"}'),
  ('20000000-0000-0000-0000-0000000000b2', 's2@n.test', '{}');
insert into public.events (id, college_id, created_by, title, status, starts_at)
values ('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-0000000000a1', 'Notify Hack', 'in_progress', now());
insert into public.registrations (id, event_id, user_id, status) values
  ('20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000b1', 'pending'),
  ('20000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000b2', 'pending');
insert into public.rounds (id, event_id, name, position, starts_at, ends_at) values
  ('20000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000e1', 'Prelims', 1,
   now() - interval '1 hour', now() + interval '10 hours'),
  ('20000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-0000000000e1', 'Finals', 2,
   now() + interval '3 days', now() + interval '4 days');

-- Approving a registration notifies the student
update public.registrations set status = 'approved';
do $$ begin
  assert (select count(*) from public.notifications where type = 'registration_approved') = 2, 'approval notifies';
end $$;

-- Round opened + due in 24h, each sent once, only to approved participants without a submission
insert into public.submissions (round_id, registration_id, content)
values ('20000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000c2', 'done');
do $$ begin
  assert public.send_round_reminders() = 2, 'one opened and one due reminder for Prelims';
  assert public.send_round_reminders() = 0, 'reminders are not repeated';
  assert (select count(*) from public.notifications where type = 'round_opened') = 2, 'both participants hear it opened';
  assert (select count(*) from public.notifications where type = 'deadline_24h') = 1, 'only the one without a submission is reminded';
end $$;

-- Results and certificates
insert into public.round_outcomes (round_id, registration_id, outcome)
values ('20000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000c1', 'advanced');
insert into public.certificates (event_id, user_id, kind, title, verification_code)
values ('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000b1', 'winner', 'First place', 'ABC123');
do $$ begin
  assert (select count(*) from public.notifications where type = 'round_result') = 1, 'results notify';
  assert (select count(*) from public.notifications where type = 'certificate_issued') = 1, 'certificates notify';
end $$;

set role anon;
do $$ begin
  assert (select recipient from public.verify_certificate(' abc123 ')) = 'Ravi Kumar', 'anyone can verify a certificate';
  assert not exists (select 1 from public.verify_certificate('nope')), 'unknown codes return nothing';
  assert (select verification_code from public.verify_certificate('abc123')) = 'ABC123', 'returns the normalised code';
end $$;
reset role;
