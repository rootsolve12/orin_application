-- Portfolio (atlas STU-50W, STU-51W, PUB-20W): what a student shows, to whom,
-- and how often it is viewed.

create table public.portfolio_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- public: anyone with the link; members: signed-in Orin users; private: only me.
  visibility text not null default 'members' check (visibility in ('public', 'members', 'private')),
  theme text not null default 'iris' check (theme in ('iris', 'teal', 'ink', 'amber')),
  show_events boolean not null default true,
  show_certificates boolean not null default true,
  show_skills boolean not null default true,
  -- Events to feature first, in order. Only completed events I took part in are shown.
  featured uuid[] not null default '{}' check (cardinality(featured) <= 12),
  updated_at timestamptz not null default now()
);
create trigger portfolio_settings_touch before update on public.portfolio_settings
  for each row execute function public.touch_updated_at();
alter table public.portfolio_settings enable row level security;
create policy portfolio_settings_own on public.portfolio_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.portfolio_views (
  user_id uuid not null references public.profiles (id) on delete cascade,
  viewed_on date not null default current_date,
  views int not null default 0,
  primary key (user_id, viewed_on)
);
alter table public.portfolio_views enable row level security;
create policy portfolio_views_own on public.portfolio_views for select to authenticated
  using (user_id = auth.uid());

create or replace function public.can_view_portfolio(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or case coalesce((select visibility from public.portfolio_settings where user_id = p_user), 'members')
    when 'public' then true
    when 'members' then auth.uid() is not null
    else false
  end
$$;

-- Everything a portfolio page shows, or null when the caller may not see it.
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
        from public.certificates c join public.events e on e.id = c.event_id where c.user_id = p_user), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.profiles p
  cross join s
  left join public.colleges col on col.id = p.college_id
  where p.id = p_user and public.can_view_portfolio(p_user)
$$;
grant execute on function public.public_portfolio(uuid) to anon, authenticated;

-- Counts a view by someone other than the owner, one row per day.
create or replace function public.record_portfolio_view(p_user uuid)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.portfolio_views (user_id, viewed_on, views)
  select p_user, current_date, 1
   where p_user is distinct from auth.uid() and public.can_view_portfolio(p_user)
     and exists (select 1 from public.profiles where id = p_user)
  on conflict (user_id, viewed_on) do update set views = public.portfolio_views.views + 1
$$;
grant execute on function public.record_portfolio_view(uuid) to anon, authenticated;
