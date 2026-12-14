-- Portfolio pages also list achievements that the student's college has verified.
-- They follow the same visibility switch as certificates.

create or replace function public.public_portfolio(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(ps.visibility, 'members') visibility, coalesce(ps.theme, 'iris') theme,
           coalesce(ps.show_events, true) show_events, coalesce(ps.show_certificates, true) show_certificates,
           coalesce(ps.show_skills, true) show_skills, coalesce(ps.featured, '{}') featured
      from (select 1) one left join public.portfolio_settings ps on ps.user_id = p_user
  ),
  ev as (
    select e.id, e.title, e.category, e.starts_at, col.name college,
           coalesce(array_agg(c.kind) filter (where c.kind is not null), '{}') kinds,
           coalesce(array_agg(c.title) filter (where c.kind <> 'participation'), '{}') awards
      from public.registrations r
      join public.events e on e.id = r.event_id
      join public.colleges col on col.id = e.college_id
      left join public.certificates c on c.event_id = e.id and c.user_id = r.user_id
     where r.user_id = p_user and r.status = 'approved' and e.status in ('completed', 'archived')
     group by e.id, col.name
  )
  select jsonb_build_object(
    'user_id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url, 'headline', p.headline, 'bio', p.bio,
    'college', col.name, 'city', col.city,
    'skills', case when s.show_skills then to_jsonb(p.skills) else '[]'::jsonb end,
    'settings', jsonb_build_object('visibility', s.visibility, 'theme', s.theme, 'show_events', s.show_events,
                                   'show_certificates', s.show_certificates, 'show_skills', s.show_skills, 'featured', to_jsonb(s.featured)),
    'stats', jsonb_build_object(
      'events', (select count(*) from ev),
      'podiums', (select count(*) from ev where 'winner' = any (ev.kinds)),
      'certificates', (select count(*) from public.certificates c where c.user_id = p_user),
      'skills', cardinality(p.skills)),
    'events', case when s.show_events then coalesce((
      select jsonb_agg(jsonb_build_object('event_id', ev.id, 'title', ev.title, 'category', ev.category, 'starts_at', ev.starts_at,
                                          'college', ev.college, 'kinds', to_jsonb(ev.kinds), 'awards', to_jsonb(ev.awards),
                                          'featured', ev.id = any (s.featured))
                       order by array_position(s.featured, ev.id) nulls last, ev.starts_at desc nulls last)
        from ev), '[]'::jsonb) else '[]'::jsonb end,
    'certificates', case when s.show_certificates then coalesce((
      select jsonb_agg(jsonb_build_object('title', c.title, 'kind', c.kind, 'event_title', e.title, 'code', c.verification_code)
                       order by c.issued_at desc)
        from public.certificates c join public.events e on e.id = c.event_id where c.user_id = p_user), '[]'::jsonb) else '[]'::jsonb end,
    'achievements', case when s.show_certificates then coalesce((
      select jsonb_agg(jsonb_build_object('title', a.title, 'kind', a.kind, 'issuer', a.issuer, 'achieved_on', a.achieved_on, 'link', a.link)
                       order by a.achieved_on desc nulls last, a.created_at desc)
        from public.achievements a where a.user_id = p_user and a.status = 'verified'), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.profiles p
  cross join s
  left join public.colleges col on col.id = p.college_id
  where p.id = p_user and public.can_view_portfolio(p_user)
$$;
grant execute on function public.public_portfolio(uuid) to anon, authenticated;
