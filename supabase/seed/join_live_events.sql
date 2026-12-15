-- Optional: registers one person on both events and approves them, so the live screens
-- (Live now, entry pass, quiz, workspace) can be tried. A live event is closed to new sign-ups,
-- so this is the only way in. Replace the email below, then run it once as the project owner.
insert into public.registrations (event_id, user_id, status)
select e.id, u.id, 'approved'
  from auth.users u
 cross join public.events e
 where lower(u.email) = lower('PUT-YOUR-EMAIL-HERE')
   and e.id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002')
on conflict (event_id, user_id) do update set status = 'approved';
