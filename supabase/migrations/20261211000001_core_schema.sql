-- Orin core schema: colleges, people, events, rounds, participation, engagement, moderation.
-- Business rules live here (RLS + functions) so the web app and the native Android app share them.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('student', 'organizer', 'college_admin', 'super_admin');
create type public.college_status as enum ('active', 'suspended');
create type public.request_status as enum ('pending', 'approved', 'rejected');
create type public.event_status as enum (
  'draft', 'pending_approval', 'published', 'registration_closed', 'in_progress', 'completed', 'archived'
);
create type public.event_mode as enum ('online', 'offline', 'hybrid');
create type public.round_type as enum ('submission', 'quiz', 'interview', 'presentation', 'offline', 'other');
create type public.registration_status as enum ('pending', 'approved', 'rejected', 'waitlisted', 'withdrawn');
create type public.round_outcome as enum ('pending', 'advanced', 'eliminated');
create type public.certificate_kind as enum ('participation', 'merit', 'winner');
create type public.flag_status as enum ('open', 'dismissed', 'actioned');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Colleges and people
-- ---------------------------------------------------------------------------
create table public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  city text,
  country text,
  logo_url text,
  status public.college_status not null default 'active',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text,
  role public.app_role not null default 'student',
  college_id uuid references public.colleges (id) on delete set null,
  headline text check (char_length(headline) <= 160),
  bio text check (char_length(bio) <= 2000),
  skills text[] not null default '{}',
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_college_idx on public.profiles (college_id);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create table public.organizer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  college_id uuid not null references public.colleges (id) on delete cascade,
  club_name text not null check (char_length(club_name) between 2 and 160),
  reason text check (char_length(reason) <= 2000),
  status public.request_status not null default 'pending',
  review_note text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index organizer_requests_one_pending
  on public.organizer_requests (user_id) where status = 'pending';

create table public.college_admin_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  college_id uuid references public.colleges (id) on delete cascade,
  college_name text not null check (char_length(college_name) between 2 and 200),
  college_city text,
  designation text not null check (char_length(designation) between 2 and 120),
  proof_url text,
  status public.request_status not null default 'pending',
  review_note text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index college_admin_requests_one_pending
  on public.college_admin_requests (user_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Events and rounds
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  title text not null check (char_length(title) between 3 and 160),
  summary text check (char_length(summary) <= 300),
  category text,
  mode public.event_mode not null default 'offline',
  venue text,
  banner_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  team_min int not null default 1 check (team_min >= 1),
  team_max int not null default 1,
  capacity int check (capacity is null or capacity > 0),
  status public.event_status not null default 'draft',
  -- Structured content (playbook Phase 1). Freeform text is markdown.
  about_text text,
  theme_tracks jsonb not null default '[]'::jsonb,
  details jsonb not null default '{}'::jsonb,
  gallery jsonb not null default '[]'::jsonb,
  contacts jsonb not null default '[]'::jsonb,
  rewards jsonb not null default '[]'::jsonb,
  about_host text,
  view_count int not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_team_size check (team_max >= team_min),
  constraint events_dates check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint events_reg_dates check (
    registration_closes_at is null or registration_opens_at is null
    or registration_closes_at >= registration_opens_at
  ),
  constraint events_json_shapes check (
    jsonb_typeof(theme_tracks) = 'array' and jsonb_typeof(details) = 'object'
    and jsonb_typeof(gallery) = 'array' and jsonb_typeof(contacts) = 'array'
    and jsonb_typeof(rewards) = 'array'
  )
);
create index events_college_idx on public.events (college_id);
create index events_status_starts_idx on public.events (status, starts_at);
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

create table public.event_organizers (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_owner boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_organizers_user_idx on public.event_organizers (user_id);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type public.round_type not null default 'submission',
  starts_at timestamptz,
  ends_at timestamptz,
  instructions text,
  cutoff int check (cutoff is null or cutoff > 0),
  position int not null,
  created_at timestamptz not null default now(),
  constraint rounds_dates check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint rounds_position_unique unique (event_id, position) deferrable initially deferred
);

-- ---------------------------------------------------------------------------
-- Participation
-- ---------------------------------------------------------------------------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique default upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8)),
  leader_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (event_id, name)
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_idx on public.team_members (user_id);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  status public.registration_status not null default 'pending',
  answers jsonb not null default '{}'::jsonb,
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);
create index registrations_user_idx on public.registrations (user_id);
create trigger registrations_touch before update on public.registrations
  for each row execute function public.touch_updated_at();

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  content text,
  links jsonb not null default '[]'::jsonb,
  files jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (round_id, registration_id)
);
create trigger submissions_touch before update on public.submissions
  for each row execute function public.touch_updated_at();

create table public.scores (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  judge_id uuid not null references public.profiles (id),
  criteria jsonb not null default '{}'::jsonb,
  total numeric(6, 2) not null default 0,
  comment text,
  created_at timestamptz not null default now(),
  unique (submission_id, judge_id)
);

create table public.round_outcomes (
  round_id uuid not null references public.rounds (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  outcome public.round_outcome not null default 'pending',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  primary key (round_id, registration_id)
);

-- ---------------------------------------------------------------------------
-- Communication and engagement
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '',
  created_at timestamptz not null default now()
);
create index announcements_event_idx on public.announcements (event_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.certificate_kind not null default 'participation',
  title text not null,
  file_path text,
  verification_code text not null unique default upper(encode(extensions.gen_random_bytes(8), 'hex')),
  issued_by uuid references public.profiles (id),
  issued_at timestamptz not null default now(),
  unique (event_id, user_id, kind)
);

create table public.watchlist (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

create table public.recently_viewed (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

create table public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android', 'web')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Moderation and audit
-- ---------------------------------------------------------------------------
create table public.event_flags (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 1000),
  status public.flag_status not null default 'open',
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  college_id uuid references public.colleges (id) on delete set null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_college_idx on public.audit_log (college_id, created_at desc);
