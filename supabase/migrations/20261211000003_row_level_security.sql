-- Orin row level security. Every table is locked down; these policies open exactly what each role needs.

-- Extra helpers for child tables
create or replace function public.round_event_id(p_round uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select event_id from public.rounds where id = p_round
$$;

create or replace function public.submission_event_id(p_submission uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select r.event_id from public.submissions s join public.rounds r on r.id = s.round_id where s.id = p_submission
$$;

create or replace function public.team_event_id(p_team uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select event_id from public.teams where id = p_team
$$;

create or replace function public.registration_event_id(p_registration uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select event_id from public.registrations where id = p_registration
$$;

create or replace function public.try_uuid(p_text text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end $$;

-- College status changes go through set_college_status
create or replace function public.guard_college_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() and (new.status is distinct from old.status or new.slug is distinct from old.slug) then
    raise exception 'That field cannot be edited here' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger colleges_guard before update on public.colleges
  for each row execute function public.guard_college_update();

alter table public.colleges enable row level security;
alter table public.profiles enable row level security;
alter table public.organizer_requests enable row level security;
alter table public.college_admin_requests enable row level security;
alter table public.events enable row level security;
alter table public.event_organizers enable row level security;
alter table public.rounds enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.registrations enable row level security;
alter table public.submissions enable row level security;
alter table public.scores enable row level security;
alter table public.round_outcomes enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.certificates enable row level security;
alter table public.watchlist enable row level security;
alter table public.recently_viewed enable row level security;
alter table public.device_tokens enable row level security;
alter table public.event_flags enable row level security;
alter table public.audit_log enable row level security;

-- colleges ------------------------------------------------------------------
create policy colleges_read on public.colleges for select to anon, authenticated
  using (status = 'active' or public.is_super_admin() or public.is_college_admin(id));
create policy colleges_edit on public.colleges for update to authenticated
  using (public.is_super_admin() or public.is_college_admin(id))
  with check (public.is_super_admin() or public.is_college_admin(id));
create policy colleges_create on public.colleges for insert to authenticated
  with check (public.is_super_admin());

-- profiles ------------------------------------------------------------------
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_edit_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- organizer_requests -------------------------------------------------------
create policy organizer_requests_read on public.organizer_requests for select to authenticated
  using (user_id = auth.uid() or public.is_college_admin(college_id) or public.is_super_admin());
create policy organizer_requests_create on public.organizer_requests for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null
    and public.my_role() = 'student'
    and exists (select 1 from public.colleges c where c.id = college_id and c.status = 'active')
  );

-- college_admin_requests ---------------------------------------------------
create policy college_admin_requests_read on public.college_admin_requests for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
create policy college_admin_requests_create on public.college_admin_requests for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null
    and public.my_role() in ('student', 'organizer')
  );

-- events ----------------------------------------------------------------------
create policy events_read on public.events for select to anon, authenticated
  using (public.can_view_event(id));
create policy events_create on public.events for insert to authenticated
  with check (
    public.my_role() in ('organizer', 'college_admin')
    and college_id = public.my_college_id()
    and exists (select 1 from public.colleges c where c.id = college_id and c.status = 'active')
  );
create policy events_edit on public.events for update to authenticated
  using (public.is_event_organizer(id) and status <> 'archived')
  with check (public.is_event_organizer(id));
create policy events_delete_draft on public.events for delete to authenticated
  using (public.is_event_owner(id) and status = 'draft');

-- event_organizers ----------------------------------------------------------
create policy event_organizers_read on public.event_organizers for select to anon, authenticated
  using (public.can_view_event(event_id));
create policy event_organizers_add on public.event_organizers for insert to authenticated
  with check (public.is_event_owner(event_id) and not is_owner);
create policy event_organizers_remove on public.event_organizers for delete to authenticated
  using (public.is_event_owner(event_id) and not is_owner);

-- rounds ----------------------------------------------------------------------
create policy rounds_read on public.rounds for select to anon, authenticated
  using (public.can_view_event(event_id));
create policy rounds_create on public.rounds for insert to authenticated
  with check (public.is_event_organizer(event_id));
create policy rounds_edit on public.rounds for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));
create policy rounds_delete on public.rounds for delete to authenticated
  using (public.is_event_organizer(event_id));

-- teams and members (joining happens through RPCs added with registration) --
create policy teams_read on public.teams for select to authenticated
  using (leader_id = auth.uid() or public.is_team_member(id) or public.can_oversee_event(event_id));
create policy teams_rename on public.teams for update to authenticated
  using (leader_id = auth.uid()) with check (leader_id = auth.uid());

create policy team_members_read on public.team_members for select to authenticated
  using (public.is_team_member(team_id) or public.can_oversee_event(public.team_event_id(team_id)));

-- registrations ---------------------------------------------------------------
create policy registrations_read on public.registrations for select to authenticated
  using (user_id = auth.uid() or public.can_oversee_event(event_id));
create policy registrations_create on public.registrations for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending' and checked_in_at is null
    and exists (
      select 1 from public.events e
      where e.id = event_id and e.status = 'published'
        and (e.registration_opens_at is null or e.registration_opens_at <= now())
        and (e.registration_closes_at is null or e.registration_closes_at > now())
    )
  );
create policy registrations_manage on public.registrations for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));

-- submissions -----------------------------------------------------------------
create policy submissions_read on public.submissions for select to authenticated
  using (public.owns_registration(registration_id) or public.can_oversee_event(public.round_event_id(round_id)));
create policy submissions_create on public.submissions for insert to authenticated
  with check (
    public.owns_registration(registration_id)
    and exists (
      select 1 from public.registrations reg join public.rounds r on r.event_id = reg.event_id
      where reg.id = registration_id and r.id = round_id and reg.status = 'approved'
        and (r.starts_at is null or r.starts_at <= now())
        and (r.ends_at is null or r.ends_at > now())
    )
  );
create policy submissions_edit on public.submissions for update to authenticated
  using (public.owns_registration(registration_id))
  with check (
    public.owns_registration(registration_id)
    and exists (
      select 1 from public.rounds r
      where r.id = round_id and (r.ends_at is null or r.ends_at > now())
    )
  );

-- scores and outcomes (organizers judge) ---------------------------------------
create policy scores_read on public.scores for select to authenticated
  using (public.can_oversee_event(public.submission_event_id(submission_id)));
create policy scores_write on public.scores for insert to authenticated
  with check (judge_id = auth.uid() and public.is_event_organizer(public.submission_event_id(submission_id)));
create policy scores_edit on public.scores for update to authenticated
  using (judge_id = auth.uid()) with check (judge_id = auth.uid());

create policy round_outcomes_read on public.round_outcomes for select to authenticated
  using (public.owns_registration(registration_id) or public.can_oversee_event(public.round_event_id(round_id)));
create policy round_outcomes_write on public.round_outcomes for insert to authenticated
  with check (public.is_event_organizer(public.round_event_id(round_id)));
create policy round_outcomes_edit on public.round_outcomes for update to authenticated
  using (public.is_event_organizer(public.round_event_id(round_id)))
  with check (public.is_event_organizer(public.round_event_id(round_id)));

-- announcements -----------------------------------------------------------------
create policy announcements_read on public.announcements for select to anon, authenticated
  using (public.can_view_event(event_id));
create policy announcements_write on public.announcements for insert to authenticated
  with check (author_id = auth.uid() and public.is_event_organizer(event_id));
create policy announcements_delete on public.announcements for delete to authenticated
  using (public.is_event_organizer(event_id));

-- notifications (written by functions only) -----------------------------------
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- certificates -----------------------------------------------------------------
create policy certificates_read on public.certificates for select to authenticated
  using (user_id = auth.uid() or public.can_oversee_event(event_id));
create policy certificates_issue on public.certificates for insert to authenticated
  with check (issued_by = auth.uid() and public.is_event_organizer(event_id));
create policy certificates_revoke on public.certificates for delete to authenticated
  using (public.is_event_organizer(event_id));

-- personal lists ------------------------------------------------------------------
create policy watchlist_own on public.watchlist for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_view_event(event_id));
create policy recently_viewed_read on public.recently_viewed for select to authenticated
  using (user_id = auth.uid());
create policy recently_viewed_clear on public.recently_viewed for delete to authenticated
  using (user_id = auth.uid());
create policy device_tokens_own on public.device_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- moderation --------------------------------------------------------------------
create policy event_flags_read on public.event_flags for select to authenticated
  using (
    reporter_id = auth.uid() or public.is_super_admin()
    or exists (select 1 from public.events e where e.id = event_id and public.is_college_admin(e.college_id))
  );
create policy event_flags_create on public.event_flags for insert to authenticated
  with check (
    reporter_id = auth.uid() and status = 'open' and reviewed_by is null and public.can_view_event(event_id)
  );

create policy audit_log_read on public.audit_log for select to authenticated
  using (public.is_super_admin() or (college_id is not null and public.is_college_admin(college_id)));

-- ---------------------------------------------------------------------------
-- Storage buckets
--   avatars/{user_id}/...                         public
--   event-media/{event_id}/...                    public (banners, gallery, track images)
--   submissions/{registration_id}/...             private
--   certificates/{event_id}/{user_id}/...         private
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('event-media', 'event-media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('submissions', 'submissions', false, 26214400, null),
  ('certificates', 'certificates', false, 5242880, array['application/pdf', 'image/png'])
on conflict (id) do nothing;

create policy storage_public_read on storage.objects for select to anon, authenticated
  using (bucket_id in ('avatars', 'event-media'));

create policy storage_avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy storage_avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy storage_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy storage_event_media_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-media'
    and public.is_event_organizer(public.try_uuid((storage.foldername(name))[1]))
  );
create policy storage_event_media_update on storage.objects for update to authenticated
  using (
    bucket_id = 'event-media'
    and public.is_event_organizer(public.try_uuid((storage.foldername(name))[1]))
  );
create policy storage_event_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-media'
    and public.is_event_organizer(public.try_uuid((storage.foldername(name))[1]))
  );

create policy storage_submissions_read on storage.objects for select to authenticated
  using (
    bucket_id = 'submissions'
    and (
      public.owns_registration(public.try_uuid((storage.foldername(name))[1]))
      or public.can_oversee_event(public.registration_event_id(public.try_uuid((storage.foldername(name))[1])))
    )
  );
create policy storage_submissions_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and public.owns_registration(public.try_uuid((storage.foldername(name))[1]))
  );

create policy storage_certificates_read on storage.objects for select to authenticated
  using (
    bucket_id = 'certificates'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or public.can_oversee_event(public.try_uuid((storage.foldername(name))[1]))
    )
  );
create policy storage_certificates_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'certificates'
    and public.is_event_organizer(public.try_uuid((storage.foldername(name))[1]))
  );

-- Realtime: the notifications drawer and live announcements subscribe to these
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.announcements;
  end if;
end $$;
