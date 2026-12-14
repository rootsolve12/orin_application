-- Removing an organizer also removes them from every event team at that college, so they can no longer
-- manage those events. Events they owned pass to the admin who removed them.
create or replace function public.revoke_organizer(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
  handed_over int;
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

  -- The admin becomes owner of every event the organizer owned at this college.
  insert into public.event_organizers (event_id, user_id, is_owner)
  select eo.event_id, auth.uid(), true
    from public.event_organizers eo
    join public.events e on e.id = eo.event_id
   where eo.user_id = p_user and eo.is_owner and e.college_id = target.college_id
  on conflict on constraint event_organizers_pkey do update set is_owner = true;
  get diagnostics handed_over = row_count;

  delete from public.event_organizers eo
   using public.events e
   where e.id = eo.event_id and eo.user_id = p_user and e.college_id = target.college_id;

  perform public.log_action('organizer.revoke', 'profile', p_user::text, target.college_id,
                            jsonb_build_object('reason', p_reason, 'events_handed_over', handed_over));
  perform public.notify(p_user, 'organizer_revoked', 'Your organizer access was removed', p_reason, null);
end $$;

revoke execute on function public.revoke_organizer(uuid, text) from public, anon;
grant execute on function public.revoke_organizer(uuid, text) to authenticated;
