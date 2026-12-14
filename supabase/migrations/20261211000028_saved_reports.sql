-- Saved report setups for the college report builder. Shared by the college's admins.

create table public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  dataset text not null check (dataset in ('events', 'students', 'departments')),
  hidden_columns text[] not null default '{}',
  search text not null default '' check (char_length(search) <= 200),
  date_from date,
  date_to date,
  created_at timestamptz not null default now(),
  check (date_from is null or date_to is null or date_from <= date_to)
);
create unique index saved_reports_name_idx on public.saved_reports (college_id, lower(btrim(name)));

alter table public.saved_reports enable row level security;
create policy saved_reports_read on public.saved_reports for select to authenticated
  using (public.is_college_admin(college_id));
create policy saved_reports_add on public.saved_reports for insert to authenticated
  with check (public.is_college_admin(college_id) and created_by = auth.uid());
create policy saved_reports_remove on public.saved_reports for delete to authenticated
  using (public.is_college_admin(college_id));
