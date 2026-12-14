-- Institution student directory, platform user management, support tickets and platform stats.

-- Students of my college with what they have done on Orin. College admins only.
create or replace function public.college_students()
returns table (id uuid, full_name text, headline text, skills text[], joined_events bigint, attended_events bigint, certificates bigint, last_activity timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_college uuid := public.my_college_id();
begin
  if v_college is null or not public.is_college_admin(v_college) then
    raise exception 'Only college admins can view the student directory' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.headline, p.skills,
           (select count(*) from public.registrations r where r.user_id = p.id and r.status in ('approved', 'pending', 'waitlisted')),
           (select count(*) from public.registrations r where r.user_id = p.id and r.checked_in_at is not null),
           (select count(*) from public.certificates c where c.user_id = p.id),
           (select max(r.created_at) from public.registrations r where r.user_id = p.id)
      from public.profiles p
     where p.college_id = v_college and p.role = 'student'
     order by p.full_name;
end $$;

-- Support tickets --------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category text not null default 'other' check (category in ('account', 'event', 'certificate', 'bug', 'other')),
  subject text not null check (char_length(btrim(subject)) between 3 and 160),
  status text not null default 'open' check (status in ('open', 'waiting', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_status_idx on public.support_tickets (status, updated_at desc);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  is_staff boolean not null default false,
  created_at timestamptz not null default now()
);
create index support_messages_idx on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

create policy support_tickets_read on public.support_tickets for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
create policy support_tickets_create on public.support_tickets for insert to authenticated
  with check (user_id = auth.uid() and status = 'open');
create policy support_tickets_admin_update on public.support_tickets for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy support_messages_read on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and (t.user_id = auth.uid() or public.is_super_admin())));
create policy support_messages_post on public.support_messages for insert to authenticated
  with check (
    author_id = auth.uid()
    and is_staff = public.is_super_admin()
    and exists (select 1 from public.support_tickets t where t.id = ticket_id and (t.user_id = auth.uid() or public.is_super_admin()))
  );

-- A reply moves the ticket: staff reply means waiting on the user, a user reply reopens it.
create or replace function public.support_message_effects()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.support_tickets;
begin
  select * into t from public.support_tickets where id = new.ticket_id;
  update public.support_tickets set status = case when new.is_staff then 'waiting' else 'open' end, updated_at = now() where id = new.ticket_id;
  if new.is_staff then
    perform public.notify(t.user_id, 'support_reply', 'Support replied: ' || t.subject, left(new.body, 200), '/support');
  end if;
  return new;
end $$;
create trigger support_messages_effects after insert on public.support_messages
  for each row execute function public.support_message_effects();

-- Platform users (super admin) ----------------------------------------------------
create or replace function public.admin_users(p_search text default null, p_limit int default 100)
returns table (id uuid, full_name text, email text, role public.app_role, college text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  return query
    select p.id, p.full_name, u.email::text, p.role, c.name, p.created_at
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.colleges c on c.id = p.college_id
     where p_search is null or p.full_name ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%'
     order by p.created_at desc
     limit least(greatest(p_limit, 1), 500);
end $$;

create or replace function public.set_user_role(p_user uuid, p_role public.app_role, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old public.app_role;
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a reason for the audit log' using errcode = '22023'; end if;
  select role into v_old from public.profiles where id = p_user;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  if p_role = 'college_admin' and (select college_id from public.profiles where id = p_user) is null then
    raise exception 'A college admin needs a college on their profile' using errcode = '22023';
  end if;
  update public.profiles set role = p_role where id = p_user;
  perform public.log_action('user.role', 'user', p_user::text, (select college_id from public.profiles where id = p_user),
                            jsonb_build_object('from', v_old, 'to', p_role, 'reason', p_reason));
  perform public.notify(p_user, 'role_changed', 'Your Orin role changed', 'You are now: ' || p_role::text, '/home');
end $$;

create or replace function public.admin_platform_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'users_by_role', (select coalesce(jsonb_object_agg(role, n), '{}'::jsonb) from (select role, count(*) n from public.profiles group by role) x),
    'colleges_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.colleges group by status) x),
    'events_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.events group by status) x),
    'registrations', (select count(*) from public.registrations where status <> 'withdrawn'),
    'registrations_30d', (select count(*) from public.registrations where created_at > now() - interval '30 days'),
    'certificates', (select count(*) from public.certificates),
    'open_tickets', (select count(*) from public.support_tickets where status <> 'resolved'),
    'open_flags', (select count(*) from public.event_flags where status = 'open')
  );
end $$;

grant execute on function public.college_students(), public.admin_users(text, int), public.set_user_role(uuid, public.app_role, text), public.admin_platform_stats() to authenticated;
revoke execute on function public.college_students(), public.admin_users(text, int), public.set_user_role(uuid, public.app_role, text), public.admin_platform_stats() from anon, public;
