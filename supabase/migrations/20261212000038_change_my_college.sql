-- Students can change their own college. The column stays locked for direct writes (see guard_profile_update);
-- this function is the only path. Organizers and college admins keep their college: their events and
-- permissions belong to it, so they ask support instead.
create or replace function public.change_my_college(p_college uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_role public.app_role;
  v_old uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select role, college_id into v_role, v_old from public.profiles where id = auth.uid();
  if v_role is distinct from 'student' then
    raise exception 'Organizers and admins change college through support' using errcode = '42501';
  end if;
  if not exists (select 1 from public.colleges where id = p_college and status = 'active') then
    raise exception 'That college is not active' using errcode = '22023';
  end if;
  if v_old is not distinct from p_college then
    return;
  end if;
  update public.profiles set college_id = p_college, department_id = null where id = auth.uid();
  perform public.log_action('profile.college', 'user', auth.uid()::text, p_college,
                            jsonb_build_object('from', v_old, 'to', p_college));
end $$;
revoke execute on function public.change_my_college(uuid) from public, anon;
grant execute on function public.change_my_college(uuid) to authenticated;
