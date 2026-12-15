-- Takes the two events off. Rounds, quiz questions, announcements, registrations and
-- submissions for them are removed with the events (they cascade).
delete from public.events
 where id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');
