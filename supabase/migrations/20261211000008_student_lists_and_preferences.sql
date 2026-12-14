-- Saved lists (atlas STU-05) and notification preferences (STU-55).

-- Named lists of saved events. "All" in the app is the watchlist itself; lists group saved events.
create table public.saved_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.saved_list_items (
  list_id uuid not null references public.saved_lists (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, event_id)
);

alter table public.saved_lists enable row level security;
alter table public.saved_list_items enable row level security;

create policy saved_lists_own on public.saved_lists for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy saved_list_items_own on public.saved_list_items for all to authenticated
  using (exists (select 1 from public.saved_lists l where l.id = list_id and l.user_id = auth.uid()))
  with check (
    exists (select 1 from public.saved_lists l where l.id = list_id and l.user_id = auth.uid())
    and public.can_view_event(event_id)
  );

-- Notification preferences: which categories a person has turned off.
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  muted text[] not null default '{}'
    check (muted <@ array['registration', 'round_opened', 'deadline', 'results', 'certificates', 'team']::text[]),
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
create policy notification_preferences_own on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Which preference category a notification type belongs to. Account and moderation messages have none,
-- so they always arrive.
create or replace function public.notification_category(p_type text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_type like 'registration\_%' then 'registration'
    when p_type = 'round_opened' then 'round_opened'
    when p_type = 'deadline_24h' then 'deadline'
    when p_type = 'round_result' then 'results'
    when p_type = 'certificate_issued' then 'certificates'
    when p_type like 'team\_%' then 'team'
    else null
  end
$$;

-- Every notification, whichever function writes it, passes through this filter.
create or replace function public.respect_notification_preferences()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cat text := public.notification_category(new.type);
begin
  if cat is not null and exists (
    select 1 from public.notification_preferences p where p.user_id = new.user_id and cat = any (p.muted)
  ) then
    return null;
  end if;
  return new;
end $$;

create trigger notifications_respect_preferences
  before insert on public.notifications
  for each row execute function public.respect_notification_preferences();

revoke execute on function public.respect_notification_preferences() from public, anon, authenticated;
