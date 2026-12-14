-- Readable portfolio links (/p/<username>) and details for featured events:
-- a picture, a short description and a project or code link, so visitors can see what was built.

alter table public.portfolio_settings
  add column username text unique
    check (username ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and username !~ '--');

-- Old /p/<user id> links keep working; the page looks the username up to redirect.
-- Only the id comes back, and public_portfolio still applies the visibility rules.
create or replace function public.portfolio_user_by_username(p_username text)
returns uuid language sql stable security definer set search_path = '' as $$
  select user_id from public.portfolio_settings where username = lower(trim(p_username))
$$;
grant execute on function public.portfolio_user_by_username(text) to anon, authenticated;

create table public.portfolio_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  image_url text check (image_url is null or image_url ~ '^https://'),
  summary text check (summary is null or char_length(summary) <= 280),
  link text check (link is null or (link ~ '^https?://' and char_length(link) <= 500)),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create trigger portfolio_items_touch before update on public.portfolio_items
  for each row execute function public.touch_updated_at();
alter table public.portfolio_items enable row level security;
create policy portfolio_items_own on public.portfolio_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Same as migration 27, plus the username and each event's picture, description and link.
create or replace function public.public_portfolio(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(ps.visibility, 'members') visibility, coalesce(ps.theme, 'iris') theme,
           coalesce(ps.show_events, true) show_events, coalesce(ps.show_certificates, true) show_certificates,
           coalesce(ps.show_skills, true) show_skills, coalesce(ps.featured, '{}') featured, ps.username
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
                                   'show_certificates', s.show_certificates, 'show_skills', s.show_skills, 'featured', to_jsonb(s.featured),
                                   'username', s.username),
    'stats', jsonb_build_object(
      'events', (select count(*) from ev),
      'podiums', (select count(*) from ev where 'winner' = any (ev.kinds)),
      'certificates', (select count(*) from public.certificates c where c.user_id = p_user),
      'skills', cardinality(p.skills)),
    'events', case when s.show_events then coalesce((
      select jsonb_agg(jsonb_build_object('event_id', ev.id, 'title', ev.title, 'category', ev.category, 'starts_at', ev.starts_at,
                                          'college', ev.college, 'kinds', to_jsonb(ev.kinds), 'awards', to_jsonb(ev.awards),
                                          'featured', ev.id = any (s.featured),
                                          'image_url', pi.image_url, 'summary', pi.summary, 'link', pi.link)
                       order by array_position(s.featured, ev.id) nulls last, ev.starts_at desc nulls last)
        from ev left join public.portfolio_items pi on pi.user_id = p_user and pi.event_id = ev.id), '[]'::jsonb) else '[]'::jsonb end,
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

-- The data export and account deletion cover the new portfolio details (same as migration 35 otherwise).
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'registrations', coalesce((select jsonb_agg(to_jsonb(r)) from public.registrations r where r.user_id = uid), '[]'),
    'team_memberships', coalesce((select jsonb_agg(to_jsonb(t)) from public.team_members t where t.user_id = uid), '[]'),
    'certificates', coalesce((select jsonb_agg(to_jsonb(c)) from public.certificates c where c.user_id = uid), '[]'),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a)) from public.achievements a where a.user_id = uid), '[]'),
    'applications', coalesce((select jsonb_agg(to_jsonb(a)) from public.applications a where a.user_id = uid), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n)) from public.notifications n where n.user_id = uid), '[]'),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n where n.user_id = uid),
    'profile_details', (select to_jsonb(d) from public.profile_details d where d.user_id = uid),
    'portfolio_settings', (select to_jsonb(s) from public.portfolio_settings s where s.user_id = uid),
    'portfolio_items', coalesce((select jsonb_agg(to_jsonb(i)) from public.portfolio_items i where i.user_id = uid), '[]'),
    'saved_events', coalesce((select jsonb_agg(to_jsonb(w)) from public.watchlist w where w.user_id = uid), '[]'),
    'support_tickets', coalesce((select jsonb_agg(to_jsonb(s)) from public.support_tickets s where s.user_id = uid), '[]'),
    'circle_posts', coalesce((select jsonb_agg(to_jsonb(p)) from public.circle_posts p where p.author_id = uid), '[]'),
    'team_messages', coalesce((select jsonb_agg(to_jsonb(m)) from public.team_messages m where m.author_id = uid), '[]')
  );
end $$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

create or replace function public.delete_my_account()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and role in ('super_admin')) then
    raise exception 'A platform admin account cannot be deleted here' using errcode = '42501';
  end if;
  begin
    delete from auth.users where id = uid;
    return 'deleted';
  exception when foreign_key_violation then
    null; -- fall through to anonymising
  end;

  delete from public.notifications where user_id = uid;
  delete from public.device_tokens where user_id = uid;
  delete from public.watchlist where user_id = uid;
  delete from public.saved_lists where user_id = uid;
  delete from public.achievements where user_id = uid;
  delete from public.applications where user_id = uid;
  delete from public.support_tickets where user_id = uid;
  delete from public.profile_details where user_id = uid;
  delete from public.portfolio_items where user_id = uid;
  delete from public.portfolio_settings where user_id = uid;
  delete from public.notification_preferences where user_id = uid;
  delete from public.certificates where user_id = uid;
  delete from public.team_members where user_id = uid;
  delete from public.registrations where user_id = uid;
  update public.profiles
     set full_name = 'Deleted user', avatar_url = null, headline = null, bio = null, skills = '{}',
         college_id = null, department_id = null, onboarded_at = null
   where id = uid;
  update auth.users
     set email = 'deleted-' || uid::text || '@deleted.invalid', raw_user_meta_data = '{}'::jsonb
   where id = uid;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'banned_until') then
    execute 'update auth.users set banned_until = ''infinity'', encrypted_password = null, phone = null where id = $1' using uid;
  end if;
  if to_regclass('auth.identities') is not null then
    execute 'delete from auth.identities where user_id = $1' using uid;
  end if;
  return 'anonymised';
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
