-- Departments: a college admin defines them; students and events can belong to one, and the
-- college sees participation rolled up by department.

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  created_at timestamptz not null default now()
);
create unique index departments_name_idx on public.departments (college_id, lower(btrim(name)));

alter table public.profiles add column department_id uuid references public.departments (id) on delete set null;
alter table public.events add column department_id uuid references public.departments (id) on delete set null;
create index profiles_department_idx on public.profiles (department_id);
create index events_department_idx on public.events (department_id);

alter table public.departments enable row level security;
create policy departments_read on public.departments for select to authenticated
  using (college_id = public.my_college_id() or public.is_college_admin(college_id) or public.is_super_admin());
create policy departments_manage on public.departments for all to authenticated
  using (public.is_college_admin(college_id)) with check (public.is_college_admin(college_id));

-- A profile or event can only point at a department of its own college.
create or replace function public.check_department_college()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.department_id is not null and not exists (
    select 1 from public.departments d where d.id = new.department_id and d.college_id = new.college_id
  ) then
    raise exception 'That department belongs to a different college' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger profiles_department_check before insert or update of department_id, college_id on public.profiles
  for each row execute function public.check_department_college();
create trigger events_department_check before insert or update of department_id, college_id on public.events
  for each row execute function public.check_department_college();
revoke execute on function public.check_department_college() from public, anon, authenticated;

-- Participation by department, for the college admin.
create or replace function public.department_rollup()
returns table (id uuid, name text, students bigint, events bigint, completed_events bigint, registrations bigint, attended bigint, certificates bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_college uuid := public.my_college_id();
begin
  if v_college is null or not public.is_college_admin(v_college) then
    raise exception 'Only college admins can view departments' using errcode = '42501';
  end if;
  return query
    select d.id, d.name,
      (select count(*) from public.profiles p where p.department_id = d.id and p.role = 'student'),
      (select count(*) from public.events e where e.department_id = d.id and e.status <> 'draft'),
      (select count(*) from public.events e where e.department_id = d.id and e.status in ('completed', 'archived')),
      (select count(*) from public.registrations r join public.events e on e.id = r.event_id
        where e.department_id = d.id and r.status in ('approved', 'pending', 'waitlisted')),
      (select count(*) from public.registrations r join public.events e on e.id = r.event_id
        where e.department_id = d.id and r.checked_in_at is not null),
      (select count(*) from public.certificates c join public.events e on e.id = c.event_id where e.department_id = d.id)
    from public.departments d
   where d.college_id = v_college
   order by d.name;
end $$;
grant execute on function public.department_rollup() to authenticated;
revoke execute on function public.department_rollup() from anon, public;
