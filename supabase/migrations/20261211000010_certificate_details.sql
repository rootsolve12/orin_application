-- Certificate details (atlas STU-49W): the public verification lookup also
-- returns the event dates and who issued the certificate, so the certificate
-- can be rendered in full on its details and verification pages.

drop function if exists public.verify_certificate(text);
create function public.verify_certificate(p_code text)
returns table (
  title text, kind public.certificate_kind, recipient text, event_id uuid, event_title text,
  event_category text, college text, starts_at timestamptz, ends_at timestamptz,
  issuer text, issued_at timestamptz, verification_code text
)
language sql stable security definer set search_path = '' as $$
  select c.title, c.kind, p.full_name, e.id, e.title, e.category, col.name, e.starts_at, e.ends_at,
         nullif(i.full_name, ''), c.issued_at, c.verification_code
    from public.certificates c
    join public.profiles p on p.id = c.user_id
    join public.events e on e.id = c.event_id
    join public.colleges col on col.id = e.college_id
    left join public.profiles i on i.id = c.issued_by
   where c.verification_code = upper(trim(p_code))
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;
