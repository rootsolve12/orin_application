-- Mentor queue and public incident log.

-- ---------------------------------------------------------------------------
-- Mentor requests: a student asks for help; organizers and admins of the same college answer.
-- ---------------------------------------------------------------------------
create table public.mentor_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  college_id uuid not null references public.colleges (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  topic text not null check (char_length(btrim(topic)) between 3 and 120),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'claimed', 'answered', 'closed')),
  mentor_id uuid references public.profiles (id) on delete set null,
  answer text check (answer is null or char_length(btrim(answer)) between 2 and 4000),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index mentor_requests_college_idx on public.mentor_requests (college_id, status, created_at desc);
create index mentor_requests_requester_idx on public.mentor_requests (requester_id, created_at desc);

-- Who may work the queue of a college: its organizers and admins.
create or replace function public.is_mentor_for(p_college uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.college_id = p_college and p.suspended_at is null
       and p.role in ('organizer', 'college_admin')
  )
$$;

alter table public.mentor_requests enable row level security;
create policy mentor_requests_read on public.mentor_requests for select to authenticated
  using (requester_id = auth.uid() or public.is_mentor_for(college_id) or public.is_super_admin());
create policy mentor_requests_add on public.mentor_requests for insert to authenticated
  with check (
    requester_id = auth.uid() and college_id = public.my_college_id()
    and status = 'open' and mentor_id is null and answer is null
  );

-- Three open requests at a time, so the queue stays readable.
create or replace function public.limit_open_mentor_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.mentor_requests r
       where r.requester_id = new.requester_id and r.status in ('open', 'claimed')) >= 3 then
    raise exception 'You already have three open requests. Wait for an answer or close one.';
  end if;
  return new;
end $$;
create trigger mentor_requests_limit before insert on public.mentor_requests
  for each row execute function public.limit_open_mentor_requests();

create or replace function public.mentor_claim(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.mentor_requests;
begin
  select * into r from public.mentor_requests where id = p_request for update;
  if not found or not public.is_mentor_for(r.college_id) then
    raise exception 'Request not found';
  end if;
  if r.status <> 'open' then
    raise exception 'Someone has already picked this up';
  end if;
  update public.mentor_requests set status = 'claimed', mentor_id = auth.uid() where id = p_request;
  perform public.notify(r.requester_id, 'mentor_claimed', 'A mentor picked up your request', r.topic, '/mentors');
end $$;

create or replace function public.mentor_answer(p_request uuid, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.mentor_requests;
begin
  select * into r from public.mentor_requests where id = p_request for update;
  if not found or not public.is_mentor_for(r.college_id) then
    raise exception 'Request not found';
  end if;
  if r.status not in ('open', 'claimed') or (r.mentor_id is not null and r.mentor_id <> auth.uid()) then
    raise exception 'This request is not yours to answer';
  end if;
  update public.mentor_requests
     set status = 'answered', mentor_id = auth.uid(), answer = btrim(p_answer), answered_at = now()
   where id = p_request;
  perform public.notify(r.requester_id, 'mentor_answered', 'You have an answer from a mentor', r.topic, '/mentors');
end $$;

create or replace function public.mentor_close(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.mentor_requests set status = 'closed'
   where id = p_request and requester_id = auth.uid() and status <> 'closed';
  if not found then raise exception 'Request not found'; end if;
end $$;

revoke execute on function public.mentor_claim(uuid), public.mentor_answer(uuid, text), public.mentor_close(uuid),
  public.is_mentor_for(uuid), public.limit_open_mentor_requests() from public, anon;
grant execute on function public.mentor_claim(uuid), public.mentor_answer(uuid, text), public.mentor_close(uuid),
  public.is_mentor_for(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Incidents: what went wrong and when, shown on the public trust page. Only platform admins write.
-- ---------------------------------------------------------------------------
create table public.platform_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  details text check (details is null or char_length(details) <= 2000),
  severity text not null default 'minor' check (severity in ('info', 'minor', 'major')),
  status text not null default 'investigating' check (status in ('investigating', 'identified', 'monitoring', 'resolved')),
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index platform_incidents_started_idx on public.platform_incidents (started_at desc);

alter table public.platform_incidents enable row level security;
create policy platform_incidents_public_read on public.platform_incidents for select to anon, authenticated using (true);
create policy platform_incidents_admin_add on public.platform_incidents for insert to authenticated
  with check (public.is_super_admin());
create policy platform_incidents_admin_edit on public.platform_incidents for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
grant select on public.platform_incidents to anon;

create or replace function public.stamp_incident_resolved()
returns trigger language plpgsql as $$
begin
  if new.status = 'resolved' and new.resolved_at is null then new.resolved_at := now(); end if;
  if new.status <> 'resolved' then new.resolved_at := null; end if;
  return new;
end $$;
create trigger platform_incidents_resolved before insert or update on public.platform_incidents
  for each row execute function public.stamp_incident_resolved();
