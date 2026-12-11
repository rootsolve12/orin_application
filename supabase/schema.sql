-- Orin database schema for Supabase (free plan). Idempotent where practical.
create extension if not exists pgcrypto;

-- ───────────── helpers ─────────────
create or replace function public.uid_text() returns text language sql stable as $$ select auth.uid()::text $$;

-- ───────────── tables ─────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'participant' check (role in ('participant','organizer','college_admin','super_admin')),
  college_id text,
  username text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username)) where username is not null and username <> '';

create table if not exists public.colleges (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  admin_email text,
  suspended boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id text primary key default gen_random_uuid()::text,
  organizer_id text not null,
  college_id text,
  status text not null default 'draft',
  flagged boolean not null default false,
  registered_count int not null default 0,
  view_count int not null default 0,
  current_round_index int not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_organizer_idx on public.events (organizer_id);
create index if not exists events_college_idx on public.events (college_id);

create table if not exists public.rounds (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references public.events(id) on delete cascade,
  ord int not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists rounds_event_idx on public.rounds (event_id, ord);

create table if not exists public.registrations (
  event_id text not null references public.events(id) on delete cascade,
  user_id text not null,
  status text not null default 'Approved',
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists registrations_user_idx on public.registrations (user_id);

create table if not exists public.submissions (
  event_id text not null references public.events(id) on delete cascade,
  user_id text not null,
  status text not null default 'Submitted',
  data jsonb not null default '{}'::jsonb,
  evaluation jsonb,
  submitted_at timestamptz not null default now(),
  evaluated_at timestamptz,
  primary key (event_id, user_id)
);

create table if not exists public.assessments (
  event_id text not null references public.events(id) on delete cascade,
  user_id text not null,
  data jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.announcements (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references public.events(id) on delete cascade,
  organizer_id text not null,
  message text not null,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.emergencies (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references public.events(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.co_organizers (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references public.events(id) on delete cascade,
  email text not null,
  status text not null default 'invited',
  invited_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id text primary key default gen_random_uuid()::text,
  leader_id text not null,
  event_id text,
  invite_code text not null unique,
  member_ids text[] not null default '{}',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teams_event_idx on public.teams (event_id);

create table if not exists public.team_messages (
  id text primary key default gen_random_uuid()::text,
  team_id text not null references public.teams(id) on delete cascade,
  user_id text not null,
  display_name text,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists team_messages_idx on public.team_messages (team_id, created_at);

create table if not exists public.notifications (
  id text primary key default gen_random_uuid()::text,
  user_id text not null,
  type text,
  title text,
  message text,
  event_id text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.certificates (
  id text primary key,
  user_id text not null,
  event_id text,
  data jsonb not null default '{}'::jsonb,
  issued_at timestamptz not null default now()
);
create index if not exists certificates_user_idx on public.certificates (user_id);

create table if not exists public.communities (
  id text primary key default gen_random_uuid()::text,
  member_ids text[] not null default '{}',
  members_count int not null default 1,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.community_messages (
  id text primary key default gen_random_uuid()::text,
  community_id text not null references public.communities(id) on delete cascade,
  user_id text not null,
  display_name text,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists community_messages_idx on public.community_messages (community_id, created_at);

create table if not exists public.tickets (
  id text primary key default gen_random_uuid()::text,
  user_id text,
  status text not null default 'Open',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.achievements (
  id text primary key default gen_random_uuid()::text,
  user_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key default gen_random_uuid()::text,
  actor_id text,
  action text not null,
  target_type text,
  target_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.organizer_requests (
  id text primary key default gen_random_uuid()::text,
  user_id text not null,
  college_id text,
  type text not null default 'organizer',
  name text,
  status text not null default 'pending',
  data jsonb not null default '{}'::jsonb,
  resolved_by text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────── role helpers (security definer: avoid RLS recursion) ─────────────
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anon') $$;
create or replace function public.my_college() returns text language sql stable security definer set search_path = public as $$
  select (select college_id from public.profiles where id = auth.uid()) $$;
create or replace function public.is_event_owner(eid text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id = eid and e.organizer_id = auth.uid()::text)
      or exists (select 1 from public.co_organizers c where c.event_id = eid and lower(c.email) = lower(coalesce(auth.jwt() ->> 'email','')))
      or public.my_role() = 'super_admin' $$;

-- ───────────── triggers ─────────────
-- profiles: auto-create on sign-up
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, data)
  values (new.id, jsonb_build_object(
    'uid', new.id, 'email', new.email,
    'displayName', coalesce(new.raw_user_meta_data ->> 'displayName', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email,'@',1)),
    'photoURL', new.raw_user_meta_data ->> 'avatar_url',
    'onboardingComplete', false, 'skills', '[]'::jsonb,
    'eventsJoined', 0, 'certificates', 0, 'communities', 0, 'skillsEarned', 0))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- profiles: nobody can escalate to an admin role by themselves
create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
declare r text := public.my_role();
begin
  new.updated_at := now();
  if auth.uid() is null then return new; end if;               -- dashboard / service role
  if r = 'super_admin' then return new; end if;
  if old.id = auth.uid() then
    if new.role = old.role or (old.role = 'participant' and new.role = 'organizer') then return new; end if;
    raise exception 'Not allowed to change role';
  end if;
  if r = 'college_admin' then
    if new.role in ('organizer','participant') and new.college_id is not distinct from public.my_college()
       and new.data is not distinct from old.data and new.username is not distinct from old.username then return new; end if;
  end if;
  raise exception 'Not allowed';
end $$;
drop trigger if exists guard_profile_trg on public.profiles;
create trigger guard_profile_trg before update on public.profiles for each row execute function public.guard_profile();

-- events: keep registered_count correct, and protect owner-only fields
create or replace function public.bump_registered_count() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update public.events set registered_count = registered_count + 1 where id = new.event_id;
  elsif tg_op = 'DELETE' then update public.events set registered_count = greatest(registered_count - 1, 0) where id = old.event_id; end if;
  return null;
end $$;
drop trigger if exists registrations_count_trg on public.registrations;
create trigger registrations_count_trg after insert or delete on public.registrations for each row execute function public.bump_registered_count();

-- registrations: a participant may only create their own, and only the organizer changes status/check-in
create or replace function public.guard_registration() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_event_owner(new.event_id) then return new; end if;
  if new.status is distinct from old.status or new.checked_in is distinct from old.checked_in then
    raise exception 'Only the organizer can change status or check-in';
  end if;
  return new;
end $$;
drop trigger if exists guard_registration_trg on public.registrations;
create trigger guard_registration_trg before update on public.registrations for each row execute function public.guard_registration();

-- submissions: only the organizer writes the evaluation
create or replace function public.guard_submission() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_event_owner(new.event_id) then return new; end if;
  if tg_op = 'INSERT' then new.evaluation := null; new.evaluated_at := null; new.status := 'Submitted';
  else new.evaluation := old.evaluation; new.evaluated_at := old.evaluated_at; new.status := old.status; end if;
  return new;
end $$;
drop trigger if exists guard_submission_trg on public.submissions;
create trigger guard_submission_trg before insert or update on public.submissions for each row execute function public.guard_submission();

-- events: updated_at, and only super admin can change moderation flag
create or replace function public.guard_event() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.flagged is distinct from old.flagged and public.my_role() <> 'super_admin' and auth.uid() is not null then
    new.flagged := old.flagged;
  end if;
  return new;
end $$;
drop trigger if exists guard_event_trg on public.events;
create trigger guard_event_trg before update on public.events for each row execute function public.guard_event();

-- ───────────── RPCs ─────────────
create or replace function public.increment_view(eid text) returns void language sql security definer set search_path = public as $$
  update public.events set view_count = view_count + 1 where id = eid and auth.uid() is not null $$;

create or replace function public.join_team(code text) returns public.teams language plpgsql security definer set search_path = public as $$
declare t public.teams;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into t from public.teams where invite_code = upper(code);
  if not found then raise exception 'Invalid invite code'; end if;
  update public.teams set member_ids = (select array(select distinct unnest(member_ids || auth.uid()::text))), updated_at = now() where id = t.id returning * into t;
  update public.profiles set data = data || jsonb_build_object('teamId', t.id) where id = auth.uid();
  return t;
end $$;

create or replace function public.check_in(eid text, uid text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_owner(eid) then raise exception 'Only the organizer can check in'; end if;
  update public.registrations set checked_in = true, checked_in_at = now() where event_id = eid and user_id = uid;
end $$;

create or replace function public.flag_event(eid text, reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.events set flagged = true, data = data || jsonb_build_object('flagReason', left(reason, 500)) where id = eid;
end $$;

-- ───────────── Row Level Security ─────────────
do $$ declare t text; begin
  for t in select unnest(array['profiles','colleges','events','rounds','registrations','submissions','assessments','announcements','emergencies','co_organizers','teams','team_messages','notifications','certificates','communities','community_messages','tickets','achievements','audit_logs','organizer_requests']) loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;

-- drop existing policies so this script can be re-run
do $$ declare p record; begin
  for p in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop; end $$;

-- profiles
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid() and role = 'participant');
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.my_role() = 'super_admin'
         or (public.my_role() = 'college_admin' and (college_id = public.my_college()
              or exists (select 1 from public.organizer_requests r where r.user_id = profiles.id::text and r.college_id = public.my_college()))))
  with check (true);
create policy profiles_delete on public.profiles for delete to authenticated using (id = auth.uid());

-- colleges
create policy colleges_read on public.colleges for select to authenticated using (true);
create policy colleges_write on public.colleges for all to authenticated using (public.my_role() = 'super_admin') with check (public.my_role() = 'super_admin');

-- events
create policy events_read on public.events for select to authenticated using (true);
create policy events_insert on public.events for insert to authenticated
  with check (organizer_id = auth.uid()::text and public.my_role() in ('organizer','college_admin','super_admin'));
create policy events_update on public.events for update to authenticated using (public.is_event_owner(id)) with check (true);
create policy events_delete on public.events for delete to authenticated using (organizer_id = auth.uid()::text or public.my_role() = 'super_admin');

-- event children
do $$ declare t text; begin
  for t in select unnest(array['rounds','announcements','emergencies']) loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_event_owner(event_id)) with check (public.is_event_owner(event_id))', t||'_write', t);
  end loop; end $$;
create policy co_org_all on public.co_organizers for all to authenticated
  using (public.is_event_owner(event_id) or lower(email) = lower(coalesce(auth.jwt() ->> 'email','')))
  with check (public.is_event_owner(event_id));

create policy reg_read on public.registrations for select to authenticated
  using (user_id = auth.uid()::text or public.is_event_owner(event_id) or public.my_role() in ('college_admin','super_admin'));
create policy reg_insert on public.registrations for insert to authenticated with check (user_id = auth.uid()::text);
create policy reg_update on public.registrations for update to authenticated using (user_id = auth.uid()::text or public.is_event_owner(event_id)) with check (true);
create policy reg_delete on public.registrations for delete to authenticated using (user_id = auth.uid()::text or public.is_event_owner(event_id));

create policy sub_read on public.submissions for select to authenticated using (user_id = auth.uid()::text or public.is_event_owner(event_id));
create policy sub_insert on public.submissions for insert to authenticated with check (user_id = auth.uid()::text);
create policy sub_update on public.submissions for update to authenticated using (user_id = auth.uid()::text or public.is_event_owner(event_id)) with check (true);

create policy asm_read on public.assessments for select to authenticated using (user_id = auth.uid()::text or public.is_event_owner(event_id));
create policy asm_write on public.assessments for all to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- teams
create policy teams_read on public.teams for select to authenticated using (true);
create policy teams_insert on public.teams for insert to authenticated with check (leader_id = auth.uid()::text);
create policy teams_update on public.teams for update to authenticated using (leader_id = auth.uid()::text or auth.uid()::text = any(member_ids)) with check (true);
create policy teams_delete on public.teams for delete to authenticated using (leader_id = auth.uid()::text);
create policy tmsg_read on public.team_messages for select to authenticated
  using (exists (select 1 from public.teams t where t.id = team_id and auth.uid()::text = any(t.member_ids)));
create policy tmsg_insert on public.team_messages for insert to authenticated
  with check (user_id = auth.uid()::text and exists (select 1 from public.teams t where t.id = team_id and auth.uid()::text = any(t.member_ids)));

-- notifications
create policy notif_read on public.notifications for select to authenticated using (user_id = auth.uid()::text);
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid()::text);
create policy notif_insert on public.notifications for insert to authenticated with check (read = false);

-- certificates: public verification
create policy cert_read on public.certificates for select to anon, authenticated using (true);
create policy cert_insert on public.certificates for insert to authenticated
  with check (user_id = auth.uid()::text or (event_id is not null and public.is_event_owner(event_id)));

-- communities
create policy comm_read on public.communities for select to authenticated using (true);
create policy comm_write on public.communities for all to authenticated using (true) with check (true);
create policy cmsg_read on public.community_messages for select to authenticated using (true);
create policy cmsg_insert on public.community_messages for insert to authenticated with check (user_id = auth.uid()::text);

create policy tickets_insert on public.tickets for insert to authenticated with check (true);
create policy tickets_read on public.tickets for select to authenticated using (user_id = auth.uid()::text or public.my_role() = 'super_admin');
create policy ach_all on public.achievements for all to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy ach_read on public.achievements for select to authenticated using (true);

-- admin
create policy audit_insert on public.audit_logs for insert to authenticated with check (actor_id = auth.uid()::text);
create policy audit_read on public.audit_logs for select to authenticated using (public.my_role() = 'super_admin');
create policy oreq_insert on public.organizer_requests for insert to authenticated with check (user_id = auth.uid()::text);
create policy oreq_read on public.organizer_requests for select to authenticated
  using (user_id = auth.uid()::text or public.my_role() = 'super_admin' or (public.my_role() = 'college_admin' and college_id = public.my_college()));
create policy oreq_update on public.organizer_requests for update to authenticated
  using (public.my_role() = 'super_admin' or (public.my_role() = 'college_admin' and type <> 'college_admin' and college_id = public.my_college())) with check (true);

-- ───────────── realtime ─────────────
do $$ begin
  begin alter publication supabase_realtime add table public.notifications; exception when others then null; end;
  begin alter publication supabase_realtime add table public.team_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.community_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.teams; exception when others then null; end;
  begin alter publication supabase_realtime add table public.emergencies; exception when others then null; end;
end $$;

-- ───────────── storage ─────────────
insert into storage.buckets (id, name, public) values ('banners','banners',true), ('team-files','team-files',true), ('submissions','submissions',true)
  on conflict (id) do nothing;
drop policy if exists "orin_storage_read" on storage.objects;
drop policy if exists "orin_storage_upload" on storage.objects;
create policy "orin_storage_read" on storage.objects for select using (bucket_id in ('banners','team-files','submissions'));
create policy "orin_storage_upload" on storage.objects for insert to authenticated with check (bucket_id in ('banners','team-files','submissions'));
