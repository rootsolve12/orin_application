-- Public organizer profile (atlas STU-09W): the club an organizer runs and the
-- track record of the public events they host. Counts only, never personal data
-- of participants.

create or replace function public.organizer_profile(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with req as (
    select r.club_name, r.college_id, r.reviewed_at
    from public.organizer_requests r
    where r.user_id = p_user and r.status = 'approved'
    order by r.reviewed_at desc nulls last
    limit 1
  ),
  hosted as (
    select e.id, e.category
    from public.events e
    where (e.created_by = p_user
           or exists (select 1 from public.event_organizers o where o.event_id = e.id and o.user_id = p_user))
      and public.can_view_event(e.id)
      and public.is_public_status(e.status)
  )
  select jsonb_build_object(
    'user_id', p.id,
    'full_name', p.full_name,
    'avatar_url', p.avatar_url,
    'headline', p.headline,
    'club_name', coalesce(req.club_name, p.full_name),
    'college_id', c.id,
    'college_name', c.name,
    'college_city', c.city,
    'verified_at', req.reviewed_at,
    'categories', coalesce((select jsonb_agg(distinct h.category) from hosted h where h.category is not null), '[]'::jsonb),
    'event_ids', coalesce((select jsonb_agg(h.id) from hosted h), '[]'::jsonb),
    'events_hosted', (select count(*) from hosted),
    'participants', (select count(*) from public.registrations g join hosted h on h.id = g.event_id where g.status = 'approved'),
    'certificates_issued', (select count(*) from public.certificates ct join hosted h on h.id = ct.event_id)
  )
  from public.profiles p
  left join req on true
  left join public.colleges c on c.id = coalesce(req.college_id, p.college_id)
  where p.id = p_user
    and (req.club_name is not null or exists (select 1 from hosted))
$$;

grant execute on function public.organizer_profile(uuid) to anon, authenticated;
