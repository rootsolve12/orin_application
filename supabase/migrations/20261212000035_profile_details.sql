-- Extra details collected at sign-up and shown on the person's own profile page.
-- Kept apart from `profiles`, which other members can read: these rows are visible to the person, to the
-- college admins of their college, and to platform admins only.

create table public.profile_details (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  phone text check (phone is null or phone ~ '^[0-9+() -]{7,20}$'),
  roll_number text check (roll_number is null or char_length(btrim(roll_number)) between 1 and 40),
  course text check (course is null or char_length(btrim(course)) between 2 and 80),
  graduation_year smallint check (graduation_year is null or graduation_year between 2000 and 2100),
  city text check (city is null or char_length(btrim(city)) between 2 and 80),
  github_url text check (github_url is null or (github_url ~ '^https://' and char_length(github_url) <= 200)),
  linkedin_url text check (linkedin_url is null or (linkedin_url ~ '^https://' and char_length(linkedin_url) <= 200)),
  interests text[] not null default '{}' check (cardinality(interests) <= 10),
  updated_at timestamptz not null default now()
);
create trigger profile_details_touch before update on public.profile_details
  for each row execute function public.touch_updated_at();

create or replace function public.can_read_profile_details(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid()
      or public.is_super_admin()
      or exists (select 1 from public.profiles p where p.id = p_user and public.is_college_admin(p.college_id))
$$;
revoke execute on function public.can_read_profile_details(uuid) from public, anon;
grant execute on function public.can_read_profile_details(uuid) to authenticated;

alter table public.profile_details enable row level security;
create policy profile_details_read on public.profile_details for select to authenticated
  using (public.can_read_profile_details(user_id));
create policy profile_details_add on public.profile_details for insert to authenticated
  with check (user_id = auth.uid());
create policy profile_details_edit on public.profile_details for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The data export and account deletion now cover these details too.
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
