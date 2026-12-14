-- Certificate designer: each event can set who signs its certificates, an accent colour
-- from a fixed palette, and a short line of text. Anyone can read the style of an event
-- through certificate_style() so the public verification page can render it too.

create table public.event_certificate_style (
  event_id uuid primary key references public.events (id) on delete cascade,
  signatory_name text check (char_length(btrim(signatory_name)) between 2 and 80),
  signatory_title text check (char_length(btrim(signatory_title)) between 2 and 80),
  accent text not null default 'gold' check (accent in ('gold', 'iris', 'teal', 'ink')),
  note text check (char_length(note) <= 160),
  updated_at timestamptz not null default now()
);

alter table public.event_certificate_style enable row level security;

create policy certificate_style_read on public.event_certificate_style for select to authenticated
  using (public.is_event_organizer(event_id));
create policy certificate_style_write on public.event_certificate_style for insert to authenticated
  with check (public.is_event_organizer(event_id));
create policy certificate_style_update on public.event_certificate_style for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));

create or replace function public.certificate_style(p_event uuid)
returns table (signatory_name text, signatory_title text, accent text, note text)
language sql stable security definer set search_path = '' as $$
  select s.signatory_name, s.signatory_title, s.accent, s.note
    from public.event_certificate_style s
   where s.event_id = p_event
     and exists (select 1 from public.certificates c where c.event_id = p_event)
$$;
grant execute on function public.certificate_style(uuid) to anon, authenticated;
