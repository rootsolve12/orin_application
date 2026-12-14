-- Academic achievements: students record them, their college admin verifies them.

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  kind text not null default 'academic' check (kind in ('academic', 'competition', 'publication', 'scholarship', 'other')),
  issuer text check (char_length(issuer) <= 160),
  achieved_on date,
  link text check (char_length(link) <= 500 and (link is null or link ~* '^https?://')),
  details text check (char_length(details) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 500),
  created_at timestamptz not null default now()
);
create index achievements_user_idx on public.achievements (user_id, created_at desc);
create index achievements_status_idx on public.achievements (status);

alter table public.achievements enable row level security;

create or replace function public.achievement_college(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select college_id from public.profiles where id = p_user;
$$;
revoke execute on function public.achievement_college(uuid) from public, anon;
grant execute on function public.achievement_college(uuid) to authenticated;

create policy achievements_read on public.achievements for select to authenticated
  using (user_id = auth.uid() or public.is_college_admin(public.achievement_college(user_id)));
create policy achievements_add on public.achievements for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and review_note is null);
-- Only still-pending entries can be edited, and editing never changes the review fields.
create policy achievements_edit on public.achievements for update to authenticated
  using (user_id = auth.uid() and status = 'pending')
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and review_note is null);
create policy achievements_remove on public.achievements for delete to authenticated
  using (user_id = auth.uid());

create or replace function public.review_achievement(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.achievements;
begin
  select * into a from public.achievements where id = p_id;
  if not found then raise exception 'Achievement not found' using errcode = 'P0002'; end if;
  if not public.is_college_admin(public.achievement_college(a.user_id)) then
    raise exception 'Only the student''s college admin can review this' using errcode = '42501';
  end if;
  if a.status <> 'pending' then raise exception 'Already reviewed' using errcode = '22023'; end if;
  if not p_approve and char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say why it was declined' using errcode = '22023';
  end if;
  update public.achievements
     set status = case when p_approve then 'verified' else 'rejected' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(btrim(p_note), '')
   where id = p_id;
  perform public.notify(a.user_id, case when p_approve then 'achievement_verified' else 'achievement_declined' end,
                        case when p_approve then 'Verified: ' || a.title else 'Not verified: ' || a.title end,
                        nullif(btrim(p_note), ''), '/achievements');
end $$;
grant execute on function public.review_achievement(uuid, boolean, text) to authenticated;
revoke execute on function public.review_achievement(uuid, boolean, text) from anon, public;
