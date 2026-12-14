-- Platform controls for super admins: suspend accounts, maintenance mode, feature flags.

alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_reason text;

-- People cannot lift their own suspension.
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() then
    if new.role is distinct from old.role then
      raise exception 'Roles change only through an approval' using errcode = '42501';
    end if;
    if new.suspended_at is distinct from old.suspended_at or new.suspended_reason is distinct from old.suspended_reason then
      raise exception 'Suspensions are managed by platform admins' using errcode = '42501';
    end if;
    if old.college_id is not null and new.college_id is distinct from old.college_id then
      raise exception 'College can only be set once' using errcode = '42501';
    end if;
    if new.college_id is not null and old.college_id is null and not exists (
      select 1 from public.colleges where id = new.college_id and status = 'active'
    ) then
      raise exception 'That college is not active' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;

-- Key/value settings. Nobody reads or writes the table directly; the functions below are the API.
create table public.platform_settings (
  key text primary key check (key in ('maintenance', 'flags')),
  value jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
insert into public.platform_settings (key, value) values
  ('maintenance', '{"on": false, "message": ""}'),
  ('flags', '{"circles": true, "careers": true}');

-- What every client needs on load, including signed-out visitors.
create or replace function public.platform_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'maintenance', (select (value ->> 'on')::boolean from public.platform_settings where key = 'maintenance'),
    'maintenance_message', (select value ->> 'message' from public.platform_settings where key = 'maintenance'),
    'flags', (select value from public.platform_settings where key = 'flags'));
$$;
grant execute on function public.platform_status() to anon, authenticated;

create or replace function public.admin_set_maintenance(p_on boolean, p_message text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  update public.platform_settings
     set value = jsonb_build_object('on', p_on, 'message', left(coalesce(btrim(p_message), ''), 300)),
         updated_by = auth.uid(), updated_at = now()
   where key = 'maintenance';
  perform public.log_action('platform.maintenance', 'platform', 'maintenance', null, jsonb_build_object('on', p_on));
end $$;

create or replace function public.admin_set_flag(p_flag text, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  if p_flag not in ('circles', 'careers') then raise exception 'Unknown feature' using errcode = '22023'; end if;
  update public.platform_settings
     set value = value || jsonb_build_object(p_flag, p_enabled), updated_by = auth.uid(), updated_at = now()
   where key = 'flags';
  perform public.log_action('platform.flag', 'platform', p_flag, null, jsonb_build_object('enabled', p_enabled));
end $$;

create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend yourself' using errcode = '22023'; end if;
  if (select role from public.profiles where id = p_user) = 'super_admin' then
    raise exception 'Change their role first before suspending a super admin' using errcode = '22023';
  end if;
  if p_suspended and char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Give a reason. The person will see it.' using errcode = '22023';
  end if;
  update public.profiles
     set suspended_at = case when p_suspended then now() else null end,
         suspended_reason = case when p_suspended then btrim(p_reason) else null end
   where id = p_user;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  perform public.log_action(case when p_suspended then 'user.suspend' else 'user.restore' end, 'user', p_user::text,
                            (select college_id from public.profiles where id = p_user), jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.admin_suspended()
returns table (id uuid, suspended_at timestamptz, suspended_reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Super admins only' using errcode = '42501'; end if;
  return query select p.id, p.suspended_at, p.suspended_reason from public.profiles p where p.suspended_at is not null;
end $$;

grant execute on function public.admin_set_maintenance(boolean, text), public.admin_set_flag(text, boolean),
  public.admin_set_suspended(uuid, boolean, text), public.admin_suspended() to authenticated;
revoke execute on function public.admin_set_maintenance(boolean, text), public.admin_set_flag(text, boolean),
  public.admin_set_suspended(uuid, boolean, text), public.admin_suspended() from anon, public;

-- A suspended account can read but not take part: no new registrations, posts, replies or messages.
create or replace function public.block_suspended()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and exists (select 1 from public.profiles where id = auth.uid() and suspended_at is not null) then
    raise exception 'Your account is suspended' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.block_suspended() from public, anon, authenticated;
create trigger registrations_block_suspended before insert on public.registrations for each row execute function public.block_suspended();
create trigger circle_posts_block_suspended before insert on public.circle_posts for each row execute function public.block_suspended();
create trigger circle_replies_block_suspended before insert on public.circle_replies for each row execute function public.block_suspended();
create trigger team_messages_block_suspended before insert on public.team_messages for each row execute function public.block_suspended();
