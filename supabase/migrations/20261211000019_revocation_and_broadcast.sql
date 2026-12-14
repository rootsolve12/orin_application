-- Certificate revocation and emergency broadcasts.
--
-- Revoking moves a certificate into revoked_certificates, so every place that counts or lists
-- certificates (portfolio, Skill Passport, organizer stats) stops seeing it at once, while its
-- verification code keeps resolving, now flagged as revoked.

create table public.revoked_certificates (
  verification_code text primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.certificate_kind not null,
  title text not null,
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz not null,
  revoked_by uuid not null references public.profiles (id),
  revoked_at timestamptz not null default now(),
  reason text not null check (char_length(btrim(reason)) between 3 and 500)
);
alter table public.revoked_certificates enable row level security;
create policy revoked_certificates_read on public.revoked_certificates for select to authenticated
  using (user_id = auth.uid() or public.can_oversee_event(event_id));

create or replace function public.revoke_certificate(p_certificate uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.certificates;
  v_title text;
begin
  select * into c from public.certificates where id = p_certificate;
  if not found then raise exception 'Certificate not found' using errcode = 'P0002'; end if;
  if not public.is_event_organizer(c.event_id) then raise exception 'You cannot edit this event' using errcode = '42501'; end if;
  insert into public.revoked_certificates (verification_code, event_id, user_id, kind, title, issued_by, issued_at, revoked_by, reason)
  values (c.verification_code, c.event_id, c.user_id, c.kind, c.title, c.issued_by, c.issued_at, auth.uid(), p_reason);
  delete from public.certificates where id = p_certificate;
  select title into v_title from public.events where id = c.event_id;
  perform public.notify(c.user_id, 'certificate_revoked', 'A certificate for ' || v_title || ' was revoked', p_reason, '/certificates');
  perform public.log_action('certificate.revoke', 'certificate', p_certificate::text,
                            (select college_id from public.events where id = c.event_id), jsonb_build_object('reason', p_reason));
end $$;

drop function public.verify_certificate(text);
create function public.verify_certificate(p_code text)
returns table (
  title text, kind public.certificate_kind, recipient text, event_id uuid, event_title text,
  event_category text, college text, starts_at timestamptz, ends_at timestamptz,
  issuer text, issued_at timestamptz, verification_code text, revoked_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select c.title, c.kind, p.full_name, e.id, e.title, e.category, col.name, e.starts_at, e.ends_at,
         nullif(i.full_name, ''), c.issued_at, c.verification_code, null::timestamptz
    from public.certificates c
    join public.profiles p on p.id = c.user_id
    join public.events e on e.id = c.event_id
    join public.colleges col on col.id = e.college_id
    left join public.profiles i on i.id = c.issued_by
   where c.verification_code = upper(trim(p_code))
  union all
  select c.title, c.kind, p.full_name, e.id, e.title, e.category, col.name, e.starts_at, e.ends_at,
         nullif(i.full_name, ''), c.issued_at, c.verification_code, c.revoked_at
    from public.revoked_certificates c
    join public.profiles p on p.id = c.user_id
    join public.events e on e.id = c.event_id
    join public.colleges col on col.id = e.college_id
    left join public.profiles i on i.id = c.issued_by
   where c.verification_code = upper(trim(p_code))
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- Broadcast: post an announcement and notify everyone taking part in the event.
create or replace function public.broadcast_announcement(p_event uuid, p_title text, p_body text, p_urgent boolean default false)
returns int language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
  r record;
begin
  if not public.is_event_organizer(p_event) then raise exception 'You cannot edit this event' using errcode = '42501'; end if;
  if char_length(btrim(p_title)) = 0 or char_length(btrim(p_body)) = 0 then raise exception 'Add a title and a message' using errcode = '22023'; end if;
  insert into public.announcements (event_id, author_id, title, body)
  values (p_event, auth.uid(), case when p_urgent then 'URGENT: ' || btrim(p_title) else btrim(p_title) end, btrim(p_body));
  for r in select distinct user_id from public.registrations where event_id = p_event and status in ('approved', 'waitlisted') loop
    perform public.notify(r.user_id, case when p_urgent then 'broadcast_urgent' else 'announcement' end,
                          case when p_urgent then 'URGENT: ' || btrim(p_title) else btrim(p_title) end,
                          btrim(p_body), '/events/' || p_event::text || '/workspace');
    n := n + 1;
  end loop;
  perform public.log_action('event.broadcast', 'event', p_event::text, (select college_id from public.events where id = p_event),
                            jsonb_build_object('urgent', p_urgent, 'recipients', n));
  return n;
end $$;
grant execute on function public.revoke_certificate(uuid, text), public.broadcast_announcement(uuid, text, text, boolean) to authenticated;
revoke execute on function public.revoke_certificate(uuid, text), public.broadcast_announcement(uuid, text, text, boolean) from anon, public;
