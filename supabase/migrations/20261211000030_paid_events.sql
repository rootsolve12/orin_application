-- Paid events: a fee on the event, a payment state on each registration, and server-only ways to change it.

alter table public.events
  add column fee_amount numeric(10, 2) check (fee_amount is null or (fee_amount >= 0 and fee_amount <= 100000)),
  add column fee_currency text not null default 'INR' check (fee_currency = 'INR'),
  add column payment_instructions text check (char_length(payment_instructions) <= 500);

alter table public.registrations
  add column payment_status text not null default 'not_required'
    check (payment_status in ('not_required', 'awaiting', 'paid', 'refunded')),
  add column payment_order_id text,
  add column payment_id text unique,
  add column amount_paid numeric(10, 2),
  add column paid_at timestamptz;

-- A registration to a paid event starts as "awaiting" payment; to a free event, "not_required".
create or replace function public.registrations_payment_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  fee numeric;
begin
  if tg_op = 'UPDATE' and not (old.status = 'withdrawn' and new.status <> 'withdrawn') then
    return new;
  end if;
  select fee_amount into fee from public.events where id = new.event_id;
  new.payment_order_id := null;
  new.payment_id := null;
  new.amount_paid := null;
  new.paid_at := null;
  new.payment_status := case when coalesce(fee, 0) > 0 then 'awaiting' else 'not_required' end;
  return new;
end $$;
create trigger registrations_payment_defaults before insert or update on public.registrations
  for each row execute function public.registrations_payment_defaults();

-- Payment columns change only through the functions below (or the server's service role).
-- A paid event's registration cannot be approved until it is paid.
create or replace function public.registrations_payment_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.payment_status, new.payment_order_id, new.payment_id, new.amount_paid, new.paid_at)
       is distinct from (old.payment_status, old.payment_order_id, old.payment_id, old.amount_paid, old.paid_at)
     and not (old.status = 'withdrawn' and new.status <> 'withdrawn')
     and current_setting('orin.payment_rpc', true) is distinct from '1'
     and current_user in ('authenticated', 'anon') then
    raise exception 'Payment details can only be changed through payment actions' using errcode = '42501';
  end if;
  if new.status = 'approved' and old.status <> 'approved' and new.payment_status = 'awaiting' then
    raise exception 'This registration has not been paid for yet' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger registrations_payment_guard before update on public.registrations
  for each row execute function public.registrations_payment_guard();

-- Organizer records a payment they received outside the app (cash, UPI to the college, and so on),
-- or marks one refunded.
create or replace function public.organizer_set_payment(p_registration uuid, p_status text, p_reference text default null)
returns public.registrations language plpgsql security definer set search_path = '' as $$
declare
  reg public.registrations;
  fee numeric;
begin
  select * into reg from public.registrations where id = p_registration;
  if not found or not public.is_event_organizer(reg.event_id) then
    raise exception 'Registration not found' using errcode = 'P0002';
  end if;
  if p_status not in ('paid', 'awaiting', 'refunded') then
    raise exception 'Unknown payment status' using errcode = '22023';
  end if;
  select fee_amount into fee from public.events where id = reg.event_id;
  if coalesce(fee, 0) <= 0 then
    raise exception 'This event is free' using errcode = '22023';
  end if;
  perform set_config('orin.payment_rpc', '1', true);
  update public.registrations
     set payment_status = p_status,
         payment_id = case when p_status = 'paid' then coalesce(left(p_reference, 120), 'manual-' || id::text) else payment_id end,
         amount_paid = case when p_status = 'paid' then fee else amount_paid end,
         paid_at = case when p_status = 'paid' then now() else paid_at end
   where id = p_registration
   returning * into reg;
  return reg;
end $$;
revoke execute on function public.organizer_set_payment(uuid, text, text) from public, anon;
grant execute on function public.organizer_set_payment(uuid, text, text) to authenticated;

-- Used by the payment server only (service role): remember the gateway order for a registration.
create or replace function public.payment_attach_order(p_registration uuid, p_order_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('orin.payment_rpc', '1', true);
  update public.registrations set payment_order_id = p_order_id
   where id = p_registration and payment_status = 'awaiting';
end $$;

-- Used by the payment server only, after it has verified the gateway's signature. Safe to repeat.
create or replace function public.payment_confirm(p_order_id text, p_payment_id text, p_amount numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  reg public.registrations;
  fee numeric;
begin
  select * into reg from public.registrations where payment_order_id = p_order_id for update;
  if not found then
    raise exception 'Unknown order' using errcode = 'P0002';
  end if;
  if reg.payment_status = 'paid' then
    return reg.id;
  end if;
  select fee_amount into fee from public.events where id = reg.event_id;
  if p_amount is distinct from fee then
    raise exception 'Amount does not match the event fee' using errcode = '22023';
  end if;
  perform set_config('orin.payment_rpc', '1', true);
  update public.registrations
     set payment_status = 'paid', payment_id = p_payment_id, amount_paid = p_amount, paid_at = now()
   where id = reg.id;
  perform public.notify(reg.user_id, 'payment_received', 'Payment received', null,
                        '/events/' || reg.event_id::text);
  return reg.id;
end $$;

revoke execute on function public.payment_attach_order(uuid, text) from public, anon, authenticated;
revoke execute on function public.payment_confirm(text, text, numeric) from public, anon, authenticated;
grant execute on function public.payment_attach_order(uuid, text) to service_role;
grant execute on function public.payment_confirm(text, text, numeric) to service_role;
