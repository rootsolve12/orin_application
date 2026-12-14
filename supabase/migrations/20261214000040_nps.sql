-- Net Promoter Score survey: one answer per person per 90 days, asked gently on Home.
-- People answer and dismiss through functions, so the timing rules cannot be skipped from the browser.

create table public.nps_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null default 'student',
  score smallint not null check (score between 0 and 10),
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);
create index nps_responses_user_idx on public.nps_responses (user_id, created_at desc);
create index nps_responses_created_idx on public.nps_responses (created_at);

create table public.nps_prompt_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  dismissals int not null default 0,
  last_dismissed_at timestamptz
);

alter table public.nps_responses enable row level security;
alter table public.nps_prompt_state enable row level security;

create policy nps_responses_read_own on public.nps_responses for select to authenticated using (user_id = auth.uid());
create policy nps_responses_read_admin on public.nps_responses for select to authenticated using (public.is_super_admin());
create policy nps_state_read_own on public.nps_prompt_state for select to authenticated using (user_id = auth.uid());
-- No insert, update or delete policies: writes go through the functions below.

-- Should the survey card show now? Not within 90 days of an answer, not after 3 dismissals, and not within 30 days of the last one.
create or replace function public.nps_can_ask()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and not exists (select 1 from public.nps_responses r where r.user_id = auth.uid() and r.created_at > now() - interval '90 days')
     and not exists (
       select 1 from public.nps_prompt_state s
        where s.user_id = auth.uid()
          and (s.dismissals >= 3 or s.last_dismissed_at > now() - interval '30 days')
     )
$$;

create or replace function public.nps_submit(p_score int, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  who public.app_role;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_score is null or p_score < 0 or p_score > 10 then raise exception 'Score must be from 0 to 10' using errcode = '22023'; end if;
  if p_reason is not null and char_length(p_reason) > 500 then raise exception 'Keep the reason under 500 characters' using errcode = '22023'; end if;
  if exists (select 1 from public.nps_responses where user_id = uid and created_at > now() - interval '90 days') then
    raise exception 'You already answered recently. Thank you.' using errcode = '23505';
  end if;
  select role into who from public.profiles where id = uid;
  insert into public.nps_responses (user_id, role, score, reason)
  values (uid, coalesce(who, 'student'), p_score, nullif(btrim(p_reason), ''));
  -- An answer resets the dismissal count, so the next ask is 90 days away with a clean slate.
  delete from public.nps_prompt_state where user_id = uid;
end $$;

create or replace function public.nps_dismiss()
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.nps_prompt_state (user_id, dismissals, last_dismissed_at)
  values (uid, 1, now())
  on conflict (user_id) do update set dismissals = public.nps_prompt_state.dismissals + 1, last_dismissed_at = now();
end $$;

-- The super admin view: score, trend, split by role and the comments people left.
create or replace function public.admin_nps_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  total int;
  promoters int;
  detractors int;
begin
  if not public.is_super_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  select count(*), count(*) filter (where score >= 9), count(*) filter (where score <= 6)
    into total, promoters, detractors from public.nps_responses;
  return jsonb_build_object(
    'total', total,
    'promoters', promoters,
    'passives', total - promoters - detractors,
    'detractors', detractors,
    'nps', case when total = 0 then null else round(((promoters - detractors)::numeric / total) * 100) end,
    'by_role', coalesce((
      select jsonb_agg(jsonb_build_object(
        'role', role, 'responses', n,
        'nps', round(((p - d)::numeric / n) * 100)
      ) order by role)
      from (select role, count(*) n, count(*) filter (where score >= 9) p, count(*) filter (where score <= 6) d from public.nps_responses group by role) x
    ), '[]'),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'month', to_char(m, 'YYYY-MM'), 'responses', n,
        'nps', round(((p - d)::numeric / n) * 100)
      ) order by m)
      from (select date_trunc('month', created_at) m, count(*) n, count(*) filter (where score >= 9) p, count(*) filter (where score <= 6) d from public.nps_responses group by 1) y
    ), '[]'),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object('score', score, 'role', role, 'reason', reason, 'created_at', created_at) order by created_at desc)
      from (select score, role, reason, created_at from public.nps_responses where reason is not null order by created_at desc limit 50) c
    ), '[]')
  );
end $$;

revoke execute on function public.nps_can_ask() from public, anon;
revoke execute on function public.nps_submit(int, text) from public, anon;
revoke execute on function public.nps_dismiss() from public, anon;
revoke execute on function public.admin_nps_summary() from public, anon;
grant execute on function public.nps_can_ask() to authenticated;
grant execute on function public.nps_submit(int, text) to authenticated;
grant execute on function public.nps_dismiss() to authenticated;
grant execute on function public.admin_nps_summary() to authenticated;

-- The data export and account deletion cover the survey too (same as migration 39 otherwise).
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
    'team_messages', coalesce((select jsonb_agg(to_jsonb(m)) from public.team_messages m where m.author_id = uid), '[]'),
    'nps_responses', coalesce((select jsonb_agg(to_jsonb(n)) from public.nps_responses n where n.user_id = uid), '[]')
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

  delete from public.nps_responses where user_id = uid;
  delete from public.nps_prompt_state where user_id = uid;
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
