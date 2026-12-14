-- Project Studio (atlas STU-38W to STU-43W): a project lives across events,
-- keeps its files and versions, and is submitted to a round from here.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  event_id uuid references public.events (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  pitch text check (char_length(pitch) <= 80),
  description text check (char_length(description) <= 20000),
  track text,
  skills text[] not null default '{}' check (cardinality(skills) <= 20),
  repo_url text check (repo_url is null or repo_url ~ '^https://github\.com/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/?$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id);
create index projects_team_idx on public.projects (team_id);
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- Who may open a project: its creator, or any member of its team.
create or replace function public.can_access_project(p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
     where p.id = p_project
       and (p.owner_id = auth.uid()
            or (p.team_id is not null and exists (
                  select 1 from public.team_members m where m.team_id = p.team_id and m.user_id = auth.uid())))
  )
$$;

-- Storage folders are "{project_id}/...". Organizers may read the files of projects
-- linked to their event, so they can review what was submitted.
create or replace function public.can_read_project_folder(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
     where p.id::text = p_folder
       and (public.can_access_project(p.id) or (p.event_id is not null and public.can_oversee_event(p.event_id)))
  )
$$;
create or replace function public.can_write_project_folder(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p where p.id::text = p_folder and public.can_access_project(p.id))
$$;

-- A project can only join teams its creator is on, and follows the team's event.
create or replace function public.check_project_links()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id <> old.owner_id then
      raise exception 'The owner of a project cannot be changed' using errcode = '42501';
    end if;
    if new.team_id is not distinct from old.team_id and new.event_id is not distinct from old.event_id then
      return new;
    end if;
  end if;
  if new.team_id is not null then
    if not exists (select 1 from public.team_members where team_id = new.team_id and user_id = auth.uid()) then
      raise exception 'You can only link a project to a team you are on' using errcode = '42501';
    end if;
    select event_id into new.event_id from public.teams where id = new.team_id;
  end if;
  if new.event_id is not null and not public.can_view_event(new.event_id) then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  return new;
end $$;
create trigger projects_links before insert or update on public.projects
  for each row execute function public.check_project_links();

create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  mime text,
  uploaded_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint project_files_path check (path like project_id::text || '/%')
);
create index project_files_project_idx on public.project_files (project_id);

create table public.project_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  number int not null,
  label text not null check (char_length(label) between 1 and 160),
  snapshot jsonb not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  submitted_round_id uuid references public.rounds (id) on delete set null,
  unique (project_id, number)
);

alter table public.projects enable row level security;
alter table public.project_files enable row level security;
alter table public.project_versions enable row level security;

create policy projects_read on public.projects for select to authenticated using (public.can_access_project(id));
create policy projects_create on public.projects for insert to authenticated with check (owner_id = auth.uid());
create policy projects_edit on public.projects for update to authenticated
  using (public.can_access_project(id)) with check (public.can_access_project(id));
create policy projects_delete on public.projects for delete to authenticated using (owner_id = auth.uid());

create policy project_files_read on public.project_files for select to authenticated using (public.can_access_project(project_id));
create policy project_files_create on public.project_files for insert to authenticated
  with check (public.can_access_project(project_id) and uploaded_by = auth.uid());
create policy project_files_delete on public.project_files for delete to authenticated using (public.can_access_project(project_id));

create policy project_versions_read on public.project_versions for select to authenticated using (public.can_access_project(project_id));

-- Versions are written only by the functions below.
create or replace function public.project_snapshot(p_project uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', p.name, 'pitch', p.pitch, 'description', p.description, 'track', p.track,
    'skills', to_jsonb(p.skills), 'repo_url', p.repo_url,
    'files', coalesce((select jsonb_agg(jsonb_build_object('name', f.name, 'path', f.path, 'size', f.size_bytes) order by f.name)
                         from public.project_files f where f.project_id = p.id), '[]'::jsonb))
    from public.projects p where p.id = p_project
$$;

create or replace function public.save_project_version(p_project uuid, p_label text)
returns public.project_versions language plpgsql security definer set search_path = '' as $$
declare v public.project_versions;
begin
  if not public.can_access_project(p_project) then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;
  insert into public.project_versions (project_id, number, label, snapshot, created_by)
  select p_project, coalesce(max(number), 0) + 1, coalesce(nullif(btrim(p_label), ''), 'Saved version'),
         public.project_snapshot(p_project), auth.uid()
    from public.project_versions where project_id = p_project
  returning * into v;
  return v;
end $$;

-- Puts the text fields of an old version back. Files are not removed or re-added.
create or replace function public.restore_project_version(p_version uuid)
returns public.project_versions language plpgsql security definer set search_path = '' as $$
declare old public.project_versions; v public.project_versions;
begin
  select * into old from public.project_versions where id = p_version;
  if not found or not public.can_access_project(old.project_id) then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  update public.projects set
    name = old.snapshot ->> 'name', pitch = old.snapshot ->> 'pitch', description = old.snapshot ->> 'description',
    track = old.snapshot ->> 'track', repo_url = old.snapshot ->> 'repo_url',
    skills = coalesce(array(select jsonb_array_elements_text(old.snapshot -> 'skills')), '{}')
   where id = old.project_id;
  return public.save_project_version(old.project_id, 'Restored v' || old.number);
end $$;

-- Submits the project's current state to a round of its event.
create or replace function public.submit_project(p_project uuid, p_round uuid)
returns public.project_versions language plpgsql security definer set search_path = '' as $$
declare
  proj public.projects; rnd public.rounds; reg public.registrations; v public.project_versions;
  links jsonb := '[]'::jsonb; files jsonb;
begin
  select * into proj from public.projects where id = p_project;
  if not found or not public.can_access_project(p_project) then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;
  select * into rnd from public.rounds where id = p_round;
  if not found or proj.event_id is distinct from rnd.event_id then
    raise exception 'This round belongs to a different event than the project' using errcode = '22023';
  end if;
  if (rnd.starts_at is not null and rnd.starts_at > now()) or (rnd.ends_at is not null and rnd.ends_at <= now()) then
    raise exception 'This round is not open for submissions' using errcode = '22023';
  end if;
  select * into reg from public.registrations
   where event_id = rnd.event_id and user_id = auth.uid() and status = 'approved';
  if not found then
    raise exception 'You need an approved registration for this event' using errcode = '42501';
  end if;
  if coalesce(btrim(proj.description), '') = '' and proj.repo_url is null then
    raise exception 'Add a description or link a repository before submitting' using errcode = '22023';
  end if;

  if proj.repo_url is not null then links := jsonb_build_array(jsonb_build_object('label', 'Repository', 'url', proj.repo_url)); end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'bucket', 'project-files', 'path', f.path, 'size', f.size_bytes)), '[]'::jsonb)
    into files from public.project_files f where f.project_id = p_project;

  insert into public.submissions (round_id, registration_id, content, links, files)
  values (p_round, reg.id, coalesce(nullif(btrim(proj.description), ''), proj.pitch, proj.name), links, files)
  on conflict (round_id, registration_id) do update
    set content = excluded.content, links = excluded.links, files = excluded.files;

  v := public.save_project_version(p_project, rnd.name || ' submission');
  update public.project_versions set submitted_round_id = p_round where id = v.id returning * into v;
  return v;
end $$;

grant execute on function public.save_project_version(uuid, text), public.restore_project_version(uuid),
  public.submit_project(uuid, uuid) to authenticated;
revoke execute on function public.project_snapshot(uuid) from public, anon, authenticated;

-- Storage: project-files/{project_id}/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-files', 'project-files', false, 52428800, null)
on conflict (id) do nothing;
create policy storage_project_files_read on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and public.can_read_project_folder((storage.foldername(name))[1]));
create policy storage_project_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'project-files' and public.can_write_project_folder((storage.foldername(name))[1]));
create policy storage_project_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and public.can_write_project_folder((storage.foldername(name))[1]));
