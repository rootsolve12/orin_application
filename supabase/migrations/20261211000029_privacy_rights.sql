-- Privacy rights: recorded consent at sign-up, a download of your own data, and account deletion.

alter table public.profiles
  add column terms_accepted_at timestamptz,
  add column age_confirmed_at timestamptz;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url, terms_accepted_at, age_confirmed_at)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120),
    new.raw_user_meta_data ->> 'avatar_url',
    case when new.raw_user_meta_data ->> 'terms_accepted' = 'true' then now() end,
    case when new.raw_user_meta_data ->> 'age_confirmed' = 'true' then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Lets someone who signed in another way (for example Google) record the same consent.
create or replace function public.accept_terms()
returns void language sql security definer set search_path = '' as $$
  update public.profiles
     set terms_accepted_at = coalesce(terms_accepted_at, now()),
         age_confirmed_at = coalesce(age_confirmed_at, now())
   where id = auth.uid();
$$;
revoke execute on function public.accept_terms() from public, anon;
grant execute on function public.accept_terms() to authenticated;

-- Everything Orin holds about the caller that is theirs, as one JSON document.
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
    'portfolio_settings', (select to_jsonb(s) from public.portfolio_settings s where s.user_id = uid),
    'saved_events', coalesce((select jsonb_agg(to_jsonb(w)) from public.watchlist w where w.user_id = uid), '[]'),
    'support_tickets', coalesce((select jsonb_agg(to_jsonb(s)) from public.support_tickets s where s.user_id = uid), '[]'),
    'circle_posts', coalesce((select jsonb_agg(to_jsonb(p)) from public.circle_posts p where p.author_id = uid), '[]'),
    'team_messages', coalesce((select jsonb_agg(to_jsonb(m)) from public.team_messages m where m.author_id = uid), '[]')
  );
end $$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- Deletes the caller's account. Personal records go with it. Where the person wrote content that other
-- people's spaces still need (circle posts, team messages), the account cannot be removed outright, so
-- it is stripped of every personal detail, signed out for good, and that content stays under "Deleted user".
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
