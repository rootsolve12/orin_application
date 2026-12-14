-- Skill evidence and Career Bridge.
-- Events can declare the skills they exercise; a certificate for the event is the evidence.
-- Opportunities are posted by organizers; students apply and track status.

alter table public.events add column skills text[] not null default '{}';

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  posted_by uuid not null default auth.uid() references public.profiles (id),
  event_id uuid references public.events (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  company text not null check (char_length(btrim(company)) between 2 and 120),
  location text check (char_length(location) <= 120),
  kind text not null default 'internship' check (kind in ('internship', 'job', 'research', 'fellowship')),
  duration text check (char_length(duration) <= 60),
  compensation text check (char_length(compensation) <= 80),
  description text check (char_length(description) <= 4000),
  skills text[] not null default '{}',
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);
create index opportunities_open_idx on public.opportunities (is_open, created_at desc);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status text not null default 'applied' check (status in ('applied', 'shortlisted', 'interview', 'offered', 'not_selected', 'withdrawn')),
  note text check (char_length(note) <= 1000),
  interview_at timestamptz,
  created_at timestamptz not null default now(),
  unique (opportunity_id, user_id)
);

alter table public.opportunities enable row level security;
alter table public.applications enable row level security;

-- Anyone signed in sees open roles; the poster sees their own. Posters must be approved organizers.
create policy opportunities_read on public.opportunities for select to authenticated
  using (is_open or posted_by = auth.uid());
create policy opportunities_post on public.opportunities for insert to authenticated
  with check (posted_by = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('organizer', 'college_admin', 'super_admin')));
create policy opportunities_edit on public.opportunities for update to authenticated
  using (posted_by = auth.uid()) with check (posted_by = auth.uid());
create policy opportunities_delete on public.opportunities for delete to authenticated
  using (posted_by = auth.uid());

-- Students apply and withdraw; only the poster moves an application forward.
create policy applications_read on public.applications for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.opportunities o where o.id = opportunity_id and o.posted_by = auth.uid()));
create policy applications_apply on public.applications for insert to authenticated
  with check (user_id = auth.uid() and status = 'applied'
    and exists (select 1 from public.opportunities o where o.id = opportunity_id and o.is_open));
create policy applications_withdraw on public.applications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and status = 'withdrawn');
create policy applications_review on public.applications for update to authenticated
  using (exists (select 1 from public.opportunities o where o.id = opportunity_id and o.posted_by = auth.uid()))
  with check (exists (select 1 from public.opportunities o where o.id = opportunity_id and o.posted_by = auth.uid()) and status <> 'withdrawn');
