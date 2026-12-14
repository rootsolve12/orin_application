-- Team workspace (atlas STU-22W to STU-25W): channels and chat, a task board,
-- shared files and an activity feed. Everything is visible to team members only.

create type public.task_status as enum ('todo', 'in_progress', 'review', 'done');
create type public.task_priority as enum ('low', 'medium', 'high');

-- Storage paths are "{team_id}/...". Compares as text so a bad path is just "no".
create or replace function public.is_team_folder_member(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id::text = p_folder and user_id = auth.uid())
$$;

create or replace function public.is_team_leader(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team and leader_id = auth.uid())
$$;

-- Channels -------------------------------------------------------------------
create table public.team_channels (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (team_id, name),
  unique (id, team_id)
);

create or replace function public.create_general_channel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_channels (team_id, name, created_by) values (new.id, 'general', new.leader_id)
  on conflict do nothing;
  return new;
end $$;
create trigger teams_general_channel after insert on public.teams
  for each row execute function public.create_general_channel();
insert into public.team_channels (team_id, name, created_by)
select id, 'general', leader_id from public.teams on conflict do nothing;

-- Tasks ----------------------------------------------------------------------
create table public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 4000),
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references public.profiles (id) on delete set null,
  due_on date,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index team_tasks_team_idx on public.team_tasks (team_id, status);
create trigger team_tasks_touch before update on public.team_tasks
  for each row execute function public.touch_updated_at();

create or replace function public.check_task_assignee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.team_members where team_id = new.team_id and user_id = new.assignee_id
  ) then
    raise exception 'Tasks can only be assigned to team members' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.team_id <> old.team_id then
    raise exception 'A task cannot move to another team' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger team_tasks_assignee before insert or update on public.team_tasks
  for each row execute function public.check_task_assignee();

-- Files ----------------------------------------------------------------------
create table public.team_files (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  folder text check (folder ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  mime text,
  task_id uuid references public.team_tasks (id) on delete set null,
  uploaded_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint team_files_path check (path like team_id::text || '/%')
);
create index team_files_team_idx on public.team_files (team_id, created_at desc);

-- Messages -------------------------------------------------------------------
create table public.team_messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  channel_id uuid not null,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  file_id uuid references public.team_files (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (channel_id, team_id) references public.team_channels (id, team_id) on delete cascade
);
create index team_messages_channel_idx on public.team_messages (channel_id, created_at);

-- Activity -------------------------------------------------------------------
create table public.team_activity (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('joined', 'task_created', 'task_done', 'file_uploaded')),
  subject text not null,
  created_at timestamptz not null default now()
);
create index team_activity_team_idx on public.team_activity (team_id, created_at desc);

create or replace function public.log_team_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'team_members' and tg_op = 'INSERT' then
    insert into public.team_activity (team_id, actor_id, kind, subject) values (new.team_id, new.user_id, 'joined', 'the team');
  elsif tg_table_name = 'team_members' and tg_op = 'DELETE' then
    -- Work assigned to someone who left goes back to the pool.
    update public.team_tasks set assignee_id = null where team_id = old.team_id and assignee_id = old.user_id;
    return old;
  elsif tg_table_name = 'team_tasks' and tg_op = 'INSERT' then
    insert into public.team_activity (team_id, actor_id, kind, subject) values (new.team_id, new.created_by, 'task_created', new.title);
  elsif tg_table_name = 'team_tasks' then
    -- Nested so the status fields are only read on task rows.
    if new.status = 'done' and old.status <> 'done' then
      insert into public.team_activity (team_id, actor_id, kind, subject)
      values (new.team_id, coalesce(auth.uid(), new.assignee_id), 'task_done', new.title);
    end if;
  elsif tg_table_name = 'team_files' then
    insert into public.team_activity (team_id, actor_id, kind, subject) values (new.team_id, new.uploaded_by, 'file_uploaded', new.name);
  end if;
  return new;
end $$;
create trigger team_members_activity after insert or delete on public.team_members
  for each row execute function public.log_team_activity();
create trigger team_tasks_activity after insert or update of status on public.team_tasks
  for each row execute function public.log_team_activity();
create trigger team_files_activity after insert on public.team_files
  for each row execute function public.log_team_activity();

-- Row level security -----------------------------------------------------------
alter table public.team_channels enable row level security;
alter table public.team_tasks enable row level security;
alter table public.team_files enable row level security;
alter table public.team_messages enable row level security;
alter table public.team_activity enable row level security;

create policy team_channels_read on public.team_channels for select to authenticated
  using (public.is_team_member(team_id));
create policy team_channels_create on public.team_channels for insert to authenticated
  with check (public.is_team_member(team_id) and created_by = auth.uid());
create policy team_channels_delete on public.team_channels for delete to authenticated
  using (public.is_team_leader(team_id) and name <> 'general');

create policy team_tasks_read on public.team_tasks for select to authenticated
  using (public.is_team_member(team_id));
create policy team_tasks_create on public.team_tasks for insert to authenticated
  with check (public.is_team_member(team_id) and created_by = auth.uid());
create policy team_tasks_update on public.team_tasks for update to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy team_tasks_delete on public.team_tasks for delete to authenticated
  using (public.is_team_member(team_id) and (created_by = auth.uid() or public.is_team_leader(team_id)));

create policy team_files_read on public.team_files for select to authenticated
  using (public.is_team_member(team_id));
create policy team_files_create on public.team_files for insert to authenticated
  with check (public.is_team_member(team_id) and uploaded_by = auth.uid());
create policy team_files_update on public.team_files for update to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy team_files_delete on public.team_files for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_team_leader(team_id));

create policy team_messages_read on public.team_messages for select to authenticated
  using (public.is_team_member(team_id));
create policy team_messages_send on public.team_messages for insert to authenticated
  with check (public.is_team_member(team_id) and author_id = auth.uid()
              and (file_id is null or exists (select 1 from public.team_files f where f.id = file_id and f.team_id = team_messages.team_id)));
create policy team_messages_delete on public.team_messages for delete to authenticated
  using (author_id = auth.uid());

create policy team_activity_read on public.team_activity for select to authenticated
  using (public.is_team_member(team_id));

-- Storage: team-files/{team_id}/... private to the team ------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-files', 'team-files', false, 52428800, null)
on conflict (id) do nothing;

create policy storage_team_files_read on storage.objects for select to authenticated
  using (bucket_id = 'team-files' and public.is_team_folder_member((storage.foldername(name))[1]));
create policy storage_team_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'team-files' and public.is_team_folder_member((storage.foldername(name))[1]));
create policy storage_team_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'team-files' and public.is_team_folder_member((storage.foldername(name))[1]));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.team_messages, public.team_tasks;
  end if;
end $$;
