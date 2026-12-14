-- Paid events: payment state, who can change it, and the approval gate.
\set ON_ERROR_STOP 1

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false);
  if p_user is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL: expected an error: %', p_label;
exception
  when raise_exception then
    if sqlerrm like 'FAIL:%' then raise; end if;
  when others then null;
end $$;

reset role;
insert into public.colleges (id, name, slug) values ('20000000-0000-0000-0000-000000000001', 'Pay College', 'pay-college');
insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a1', 'org@p.test'),
  ('20000000-0000-0000-0000-0000000000b1', 's1@p.test'),
  ('20000000-0000-0000-0000-0000000000b2', 's2@p.test');
update public.profiles set role = 'organizer', college_id = '20000000-0000-0000-0000-000000000001'
 where id = '20000000-0000-0000-0000-0000000000a1';
insert into public.events (id, college_id, created_by, title, status, fee_amount, starts_at) values
  ('20000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-0000000000a1', 'Paid Talk', 'published', 250, now() + interval '7 days'),
  ('20000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-0000000000a1', 'Free Talk', 'published', null, now() + interval '7 days');

-- Registering
select pg_temp.act_as('20000000-0000-0000-0000-0000000000b1');
select public.register_solo('20000000-0000-0000-0000-0000000000e1');
select public.register_solo('20000000-0000-0000-0000-0000000000e2');
do $$ begin
  if (select payment_status from public.registrations where event_id = '20000000-0000-0000-0000-0000000000e1' and user_id = auth.uid()) <> 'awaiting' then
    raise exception 'FAIL: paid event should start awaiting payment'; end if;
  if (select payment_status from public.registrations where event_id = '20000000-0000-0000-0000-0000000000e2' and user_id = auth.uid()) <> 'not_required' then
    raise exception 'FAIL: free event should need no payment'; end if;
end $$;

-- A student cannot mark themselves paid
update public.registrations set payment_status = 'paid' where user_id = auth.uid();
do $$ begin
  if exists (select 1 from public.registrations where user_id = auth.uid() and payment_status = 'paid') then
    raise exception 'FAIL: student marked themselves paid'; end if;
end $$;
select pg_temp.expect_error($$select public.organizer_set_payment((select id from public.registrations where user_id = auth.uid() limit 1), 'paid', 'x')$$, 'student via rpc');
select pg_temp.expect_error($$select public.payment_confirm('order_x', 'pay_x', 250)$$, 'student confirm');

-- Gateway side (service role)
reset role;
select public.payment_attach_order((select id from public.registrations where event_id = '20000000-0000-0000-0000-0000000000e1'), 'order_1');
set role service_role;
select pg_temp.expect_error($$select public.payment_confirm('order_1', 'pay_1', 100)$$, 'wrong amount');
select public.payment_confirm('order_1', 'pay_1', 250);
select public.payment_confirm('order_1', 'pay_1', 250);
reset role;
do $$ begin
  if (select payment_status from public.registrations where payment_order_id = 'order_1') <> 'paid' then
    raise exception 'FAIL: payment not recorded'; end if;
  if (select count(*) from public.registrations where payment_id = 'pay_1') <> 1 then
    raise exception 'FAIL: repeat confirm should not duplicate'; end if;
end $$;

-- Organizer: approval gate and manual payment
select pg_temp.act_as('20000000-0000-0000-0000-0000000000a1');
select public.organizer_set_payment((select id from public.registrations where payment_order_id = 'order_1'), 'refunded', null);
reset role;
select pg_temp.act_as('20000000-0000-0000-0000-0000000000b2');
select public.register_solo('20000000-0000-0000-0000-0000000000e1');
select pg_temp.act_as('20000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$update public.registrations set status = 'approved' where user_id = '20000000-0000-0000-0000-0000000000b2' and event_id = '20000000-0000-0000-0000-0000000000e1'$$, 'approve unpaid');
select pg_temp.expect_error($$update public.registrations set payment_status = 'paid' where user_id = '20000000-0000-0000-0000-0000000000b2'$$, 'organizer direct column edit');
select public.organizer_set_payment((select id from public.registrations where user_id = '20000000-0000-0000-0000-0000000000b2' and event_id = '20000000-0000-0000-0000-0000000000e1'), 'paid', 'cash');
update public.registrations set status = 'approved' where user_id = '20000000-0000-0000-0000-0000000000b2' and event_id = '20000000-0000-0000-0000-0000000000e1';
select pg_temp.expect_error($$select public.organizer_set_payment((select id from public.registrations where event_id = '20000000-0000-0000-0000-0000000000e2' limit 1), 'paid', 'x')$$, 'free event payment');
reset role;
select 'paid events ok';
