-- People search and a year of study on the profile.

alter table public.profiles
  add column year_of_study text check (year_of_study in ('1', '2', '3', '4', '5', 'postgraduate', 'phd', 'alumni'));

-- Signed-in members can find each other by name, headline, college or skill.
-- Only people whose portfolio is not private are listed, and only these fields are returned.
create or replace function public.search_people(p_query text, p_limit int default 30)
returns table (id uuid, full_name text, avatar_url text, headline text, college text, skills text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := lower(trim(coalesce(p_query, '')));
  pattern text;
begin
  if auth.uid() is null or char_length(q) < 2 then
    return;
  end if;
  pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select p.id, p.full_name, p.avatar_url, p.headline, c.name, p.skills
      from public.profiles p
      left join public.colleges c on c.id = p.college_id
      left join public.portfolio_settings ps on ps.user_id = p.id
     where p.id <> auth.uid()
       and p.onboarded_at is not null
       and p.suspended_at is null
       and p.full_name <> '' and p.full_name <> 'Deleted user'
       and coalesce(ps.visibility, 'members') <> 'private'
       and (
         lower(p.full_name) like pattern
         or lower(coalesce(p.headline, '')) like pattern
         or lower(coalesce(c.name, '')) like pattern
         or exists (select 1 from unnest(p.skills) s where lower(s) like pattern)
       )
     order by p.full_name
     limit least(greatest(coalesce(p_limit, 30), 1), 50);
end $$;
revoke execute on function public.search_people(text, int) from public, anon;
grant execute on function public.search_people(text, int) to authenticated;
