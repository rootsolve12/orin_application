-- Campus Circles: topic communities with posts, replies and upvotes.
-- Any signed-in user can read; members post; authors and moderators moderate.

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 80),
  description text check (char_length(description) <= 600),
  college_id uuid references public.colleges (id) on delete set null,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create unique index circles_name_idx on public.circles (lower(btrim(name)));

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  is_moderator boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index circle_members_user_idx on public.circle_members (user_id);

create table public.circle_posts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  kind text not null default 'discussion' check (kind in ('discussion', 'question', 'writeup')),
  title text not null check (char_length(btrim(title)) between 3 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index circle_posts_idx on public.circle_posts (circle_id, created_at desc);

create table public.circle_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.circle_posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index circle_replies_idx on public.circle_replies (post_id, created_at);

create table public.circle_votes (
  post_id uuid not null references public.circle_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);

create or replace function public.is_circle_member(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members where circle_id = p_circle and user_id = auth.uid());
$$;
create or replace function public.is_circle_moderator(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members where circle_id = p_circle and user_id = auth.uid() and is_moderator);
$$;
create or replace function public.circle_of_post(p_post uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select circle_id from public.circle_posts where id = p_post;
$$;

-- The creator joins as the first moderator.
create or replace function public.add_circle_creator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.circle_members (circle_id, user_id, is_moderator) values (new.id, new.created_by, true);
  return new;
end $$;
create trigger circles_creator after insert on public.circles for each row execute function public.add_circle_creator();

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_posts enable row level security;
alter table public.circle_replies enable row level security;
alter table public.circle_votes enable row level security;

create policy circles_read on public.circles for select to authenticated using (true);
create policy circles_create on public.circles for insert to authenticated with check (created_by = auth.uid());
create policy circles_edit on public.circles for update to authenticated
  using (public.is_circle_moderator(id)) with check (public.is_circle_moderator(id));

create policy circle_members_read on public.circle_members for select to authenticated using (true);
create policy circle_members_join on public.circle_members for insert to authenticated
  with check (user_id = auth.uid() and is_moderator = false);
create policy circle_members_leave on public.circle_members for delete to authenticated
  using (user_id = auth.uid());

create policy circle_posts_read on public.circle_posts for select to authenticated using (true);
create policy circle_posts_create on public.circle_posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_circle_member(circle_id));
create policy circle_posts_delete on public.circle_posts for delete to authenticated
  using (author_id = auth.uid() or public.is_circle_moderator(circle_id));

create policy circle_replies_read on public.circle_replies for select to authenticated using (true);
create policy circle_replies_create on public.circle_replies for insert to authenticated
  with check (author_id = auth.uid() and public.is_circle_member(public.circle_of_post(post_id)));
create policy circle_replies_delete on public.circle_replies for delete to authenticated
  using (author_id = auth.uid() or public.is_circle_moderator(public.circle_of_post(post_id)));

create policy circle_votes_read on public.circle_votes for select to authenticated using (true);
create policy circle_votes_add on public.circle_votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_circle_member(public.circle_of_post(post_id)));
create policy circle_votes_remove on public.circle_votes for delete to authenticated
  using (user_id = auth.uid());
