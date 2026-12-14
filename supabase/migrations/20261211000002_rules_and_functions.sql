-- Orin rules: helper functions, guard triggers, privileged RPCs and audit logging.
-- Privileged changes (roles, event status, approvals) only happen through SECURITY DEFINER
-- functions below. Guard triggers reject the same changes when they come straight from a client.

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so RLS policies can call them without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.my_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.my_college_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select college_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'super_admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_college_admin(p_college uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'college_admin' and college_id = p_college
  )
$$;

create or replace function public.is_event_organizer(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_organizers where event_id = p_event and user_id = auth.uid())
$$;

create or replace function public.is_event_owner(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_organizers where event_id = p_event and user_id = auth.uid() and is_owner
  )
$$;

create or replace function public.is_public_status(p_status public.event_status)
returns boolean language sql immutable set search_path = '' as $$
  select p_status in ('published', 'registration_closed', 'in_progress', 'completed', 'archived')
$$;

-- Organizers of the event, admins of its college, and super admins: may see everything about it.
create or replace function public.can_oversee_event(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_super_admin()
      or public.is_event_organizer(p_event)
      or exists (
        select 1 from public.events e
        where e.id = p_event and public.is_college_admin(e.college_id)
      )
$$;

create or replace function public.can_view_event(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    join public.colleges c on c.id = e.college_id
    where e.id = p_event and public.is_public_status(e.status) and c.status = 'active'
  ) or public.can_oversee_event(p_event)
$$;

create or replace function public.owns_registration(p_registration uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.registrations where id = p_registration and user_id = auth.uid())
$$;

create or replace function public.is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = auth.uid())
$$;

-- True when the current statement comes straight from a signed-in or anonymous client,
-- rather than from a SECURITY DEFINER function, the dashboard or the service role.
create or replace function public.is_client_call()
returns boolean language sql stable set search_path = '' as $$
  select current_user in ('authenticated', 'anon')
$$;

-- ---------------------------------------------------------------------------
-- Internal writers (not callable by clients)
-- ---------------------------------------------------------------------------
create or replace function public.log_action(
  p_action text, p_target_type text, p_target_id text, p_college uuid, p_meta jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, college_id, meta)
  values (auth.uid(), p_action, p_target_type, p_target_id, p_college, coalesce(p_meta, '{}'::jsonb))
$$;

create or replace function public.notify(
  p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null
) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user, p_type, p_title, p_body, p_link)
$$;

-- ---------------------------------------------------------------------------
-- New users get a profile row automatically
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Guard triggers
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() then
    if new.role is distinct from old.role then
      raise exception 'Roles change only through an approval' using errcode = '42501';
    end if;
    if old.college_id is not null and new.college_id is distinct from old.college_id then
      raise exception 'College can only be set once' using errcode = '42501';
    end if;
    if new.college_id is not null and old.college_id is null and not exists (
      select 1 from public.colleges where id = new.college_id and status = 'active'
    ) then
      raise exception 'That college is not active' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

create or replace function public.guard_event_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() then
    new.status := 'draft';
    new.view_count := 0;
    new.published_at := null;
    new.created_by := auth.uid();
  end if;
  return new;
end $$;

create trigger events_guard_insert before insert on public.events
  for each row execute function public.guard_event_insert();

create or replace function public.guard_event_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() then
    if new.status is distinct from old.status then
      raise exception 'Use transition_event_status to change an event''s status' using errcode = '42501';
    end if;
    if new.college_id is distinct from old.college_id
       or new.created_by is distinct from old.created_by
       or new.view_count is distinct from old.view_count
       or new.published_at is distinct from old.published_at then
      raise exception 'That field cannot be edited' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger events_guard_update before update on public.events
  for each row execute function public.guard_event_update();

create or replace function public.add_event_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.event_organizers (event_id, user_id, is_owner)
  values (new.id, new.created_by, true)
  on conflict (event_id, user_id) do update set is_owner = true;
  return new;
end $$;

create trigger events_add_owner after insert on public.events
  for each row execute function public.add_event_owner();

-- ---------------------------------------------------------------------------
-- Client RPCs
-- ---------------------------------------------------------------------------

-- Count one view per browser session (the client calls this once per session per event)
-- and keep the signed-in user's 20 most recently viewed events.
create or replace function public.track_event_view(p_event uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_view_event(p_event) then
    return;
  end if;
  update public.events set view_count = view_count + 1 where id = p_event;
  if auth.uid() is not null then
    insert into public.recently_viewed (user_id, event_id, viewed_at)
    values (auth.uid(), p_event, now())
    on conflict (user_id, event_id) do update set viewed_at = excluded.viewed_at;
    delete from public.recently_viewed rv
    where rv.user_id = auth.uid()
      and rv.event_id not in (
        select event_id from public.recently_viewed
        where user_id = auth.uid() order by viewed_at desc limit 20
      );
  end if;
end $$;

-- Event lifecycle: draft → pending_approval → published → registration_closed → in_progress → completed → archived
create or replace function public.transition_event_status(
  p_event uuid, p_to public.event_status, p_note text default null
) returns public.events language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  is_org boolean;
  is_admin boolean;
  allowed boolean := false;
  owner_id uuid;
begin
  select * into ev from public.events where id = p_event for update;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  is_org := public.is_event_organizer(p_event);
  is_admin := public.is_super_admin() or public.is_college_admin(ev.college_id);

  if not (is_org or is_admin) then
    raise exception 'You cannot manage this event' using errcode = '42501';
  end if;

  if p_to <> 'draft' and exists (
    select 1 from public.colleges where id = ev.college_id and status <> 'active'
  ) then
    raise exception 'This college is suspended' using errcode = '42501';
  end if;

  allowed := case
    when ev.status = 'draft' and p_to = 'pending_approval' then is_org
    when ev.status = 'pending_approval' and p_to = 'draft' then is_org or is_admin
    when ev.status = 'pending_approval' and p_to = 'published' then is_admin
    when ev.status = 'published' and p_to = 'registration_closed' then is_org or is_admin
    when ev.status = 'registration_closed' and p_to = 'published' then is_org or is_admin
    when ev.status in ('published', 'registration_closed') and p_to = 'in_progress' then is_org or is_admin
    when ev.status = 'in_progress' and p_to = 'completed' then is_org or is_admin
    when ev.status = 'completed' and p_to = 'archived' then is_org or is_admin
    -- Unpublish (moderation): admins only
    when ev.status in ('published', 'registration_closed', 'in_progress') and p_to = 'draft' then is_admin
    else false
  end;

  if not allowed then
    raise exception 'Cannot move an event from % to %', ev.status, p_to using errcode = '42501';
  end if;

  if p_to = 'pending_approval' then
    if ev.starts_at is null or ev.title is null then
      raise exception 'Add a start date before submitting for approval' using errcode = '22023';
    end if;
  end if;

  update public.events
     set status = p_to,
         published_at = case when p_to = 'published' then coalesce(published_at, now()) else published_at end
   where id = p_event
   returning * into ev;

  perform public.log_action(
    'event.status.' || p_to::text, 'event', p_event::text, ev.college_id,
    jsonb_build_object('note', p_note, 'by_admin', is_admin and not is_org)
  );

  if is_admin and not is_org then
    for owner_id in select user_id from public.event_organizers where event_id = p_event loop
      perform public.notify(
        owner_id,
        case when p_to = 'published' then 'event_approved' else 'event_status_changed' end,
        case when p_to = 'published' then 'Your event "' || ev.title || '" is live'
             else 'Your event "' || ev.title || '" moved to ' || replace(p_to::text, '_', ' ') end,
        p_note,
        '/organizer/events/' || p_event::text
      );
    end loop;
  end if;

  return ev;
end $$;

-- College admin (own college) or super admin reviews a request to become an organizer.
create or replace function public.review_organizer_request(
  p_request uuid, p_approve boolean, p_note text default null
) returns public.organizer_requests language plpgsql security definer set search_path = '' as $$
declare
  req public.organizer_requests;
begin
  select * into req from public.organizer_requests where id = p_request for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if not (public.is_super_admin() or public.is_college_admin(req.college_id)) then
    raise exception 'You cannot review this request' using errcode = '42501';
  end if;
  if req.status <> 'pending' then
    raise exception 'This request was already reviewed' using errcode = '22023';
  end if;

  update public.organizer_requests
     set status = case when p_approve then 'approved'::public.request_status else 'rejected' end,
         review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_request
   returning * into req;

  if p_approve then
    update public.profiles
       set role = 'organizer', college_id = req.college_id
     where id = req.user_id and role = 'student';
  end if;

  perform public.log_action(
    case when p_approve then 'organizer_request.approve' else 'organizer_request.reject' end,
    'organizer_request', p_request::text, req.college_id, jsonb_build_object('user_id', req.user_id, 'note', p_note)
  );
  perform public.notify(
    req.user_id,
    case when p_approve then 'organizer_approved' else 'organizer_rejected' end,
    case when p_approve then 'You are now an organizer for ' || req.club_name
         else 'Your organizer request was not approved' end,
    p_note,
    case when p_approve then '/organizer' else '/become-organizer' end
  );
  return req;
end $$;

-- Super admin reviews a request to represent (administer) a college.
create or replace function public.review_college_admin_request(
  p_request uuid, p_approve boolean, p_note text default null
) returns public.college_admin_requests language plpgsql security definer set search_path = '' as $$
declare
  req public.college_admin_requests;
  v_college uuid;
  v_slug text;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can review this' using errcode = '42501';
  end if;
  select * into req from public.college_admin_requests where id = p_request for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if req.status <> 'pending' then
    raise exception 'This request was already reviewed' using errcode = '22023';
  end if;

  v_college := req.college_id;
  if p_approve and v_college is null then
    v_slug := trim(both '-' from regexp_replace(lower(req.college_name), '[^a-z0-9]+', '-', 'g'));
    if v_slug = '' then
      v_slug := 'college';
    end if;
    if exists (select 1 from public.colleges where slug = v_slug) then
      v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
    end if;
    insert into public.colleges (name, slug, city)
    values (req.college_name, v_slug, req.college_city)
    returning id into v_college;
  end if;

  update public.college_admin_requests
     set status = case when p_approve then 'approved'::public.request_status else 'rejected' end,
         college_id = v_college,
         review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_request
   returning * into req;

  if p_approve then
    update public.profiles set role = 'college_admin', college_id = v_college
     where id = req.user_id and role <> 'super_admin';
  end if;

  perform public.log_action(
    case when p_approve then 'college_admin_request.approve' else 'college_admin_request.reject' end,
    'college_admin_request', p_request::text, v_college, jsonb_build_object('user_id', req.user_id, 'note', p_note)
  );
  perform public.notify(
    req.user_id,
    case when p_approve then 'college_admin_approved' else 'college_admin_rejected' end,
    case when p_approve then 'You now manage ' || req.college_name || ' on Orin'
         else 'Your college admin request was not approved' end,
    p_note,
    case when p_approve then '/college' else '/represent-college' end
  );
  return req;
end $$;

-- College admin (same college) or super admin removes someone's organizer rights.
create or replace function public.revoke_organizer(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  select * into target from public.profiles where id = p_user for update;
  if not found or target.role <> 'organizer' then
    raise exception 'That person is not an organizer' using errcode = '22023';
  end if;
  if not (public.is_super_admin() or public.is_college_admin(target.college_id)) then
    raise exception 'You cannot revoke this organizer' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  update public.profiles set role = 'student' where id = p_user;
  perform public.log_action('organizer.revoke', 'profile', p_user::text, target.college_id,
                            jsonb_build_object('reason', p_reason));
  perform public.notify(p_user, 'organizer_revoked', 'Your organizer access was removed', p_reason, null);
end $$;

-- Super admin suspends or restores a college.
create or replace function public.set_college_status(
  p_college uuid, p_status public.college_status, p_reason text
) returns public.colleges language plpgsql security definer set search_path = '' as $$
declare
  c public.colleges;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can do this' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  update public.colleges set status = p_status where id = p_college returning * into c;
  if not found then
    raise exception 'College not found' using errcode = 'P0002';
  end if;
  perform public.log_action('college.' || p_status::text, 'college', p_college::text, p_college,
                            jsonb_build_object('reason', p_reason));
  return c;
end $$;

-- Super admin resolves a flag: dismiss it, or unpublish the event.
create or replace function public.review_event_flag(p_flag uuid, p_unpublish boolean, p_note text default null)
returns public.event_flags language plpgsql security definer set search_path = '' as $$
declare
  f public.event_flags;
  ev public.events;
begin
  if not public.is_super_admin() then
    raise exception 'Only a super admin can do this' using errcode = '42501';
  end if;
  select * into f from public.event_flags where id = p_flag for update;
  if not found then
    raise exception 'Flag not found' using errcode = 'P0002';
  end if;
  select * into ev from public.events where id = f.event_id for update;
  if p_unpublish and public.is_public_status(ev.status) and ev.status not in ('completed', 'archived') then
    update public.events set status = 'draft' where id = ev.id;
  end if;
  update public.event_flags
     set status = case when p_unpublish then 'actioned'::public.flag_status else 'dismissed' end,
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_flag returning * into f;
  perform public.log_action(
    case when p_unpublish then 'event_flag.unpublish' else 'event_flag.dismiss' end,
    'event', ev.id::text, ev.college_id, jsonb_build_object('flag_id', p_flag, 'note', p_note)
  );
  return f;
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges: internal helpers are not callable by clients
-- ---------------------------------------------------------------------------
revoke execute on function public.log_action(text, text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.add_event_owner() from public, anon, authenticated;

revoke execute on function public.transition_event_status(uuid, public.event_status, text) from public, anon;
revoke execute on function public.review_organizer_request(uuid, boolean, text) from public, anon;
revoke execute on function public.review_college_admin_request(uuid, boolean, text) from public, anon;
revoke execute on function public.revoke_organizer(uuid, text) from public, anon;
revoke execute on function public.set_college_status(uuid, public.college_status, text) from public, anon;
revoke execute on function public.review_event_flag(uuid, boolean, text) from public, anon;
grant execute on function public.transition_event_status(uuid, public.event_status, text) to authenticated;
grant execute on function public.review_organizer_request(uuid, boolean, text) to authenticated;
grant execute on function public.review_college_admin_request(uuid, boolean, text) to authenticated;
grant execute on function public.revoke_organizer(uuid, text) to authenticated;
grant execute on function public.set_college_status(uuid, public.college_status, text) to authenticated;
grant execute on function public.review_event_flag(uuid, boolean, text) to authenticated;
grant execute on function public.track_event_view(uuid) to anon, authenticated;
