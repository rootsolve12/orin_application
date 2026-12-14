# Rolling back a migration

Migrations in `supabase/migrations/` are append-only. To undo one, add a new numbered migration that reverses it; never edit or delete an applied file. Dropping a table or column deletes its data, so take a backup first (Supabase dashboard, Database, Backups) and get the person's go-ahead.

Rollback SQL for the most recent migrations (30 to 35). Earlier ones were not written with a rollback; add one here before changing them.

## 30 paid events
```sql
drop function if exists public.payment_confirm(text, text, numeric);
drop function if exists public.payment_attach_order(uuid, text);
drop function if exists public.organizer_set_payment(uuid, text, text);
drop trigger if exists registrations_payment_guard on public.registrations;
drop trigger if exists registrations_payment_defaults on public.registrations;
drop function if exists public.registrations_payment_guard();
drop function if exists public.registrations_payment_defaults();
alter table public.registrations drop column paid_at, drop column amount_paid, drop column payment_id, drop column payment_order_id, drop column payment_status;
alter table public.events drop column payment_instructions, drop column fee_currency, drop column fee_amount;
```

## 31 people and profile
```sql
drop function if exists public.search_people(text, int);
alter table public.profiles drop column year_of_study;
```

## 32 mentors and incidents
```sql
drop table if exists public.platform_incidents;
drop table if exists public.mentor_requests;
```

## 33 incident trigger search path
```sql
alter function public.stamp_incident_resolved() reset search_path;
```

## 34 scheduled reports
```sql
select cron.unschedule('orin-scheduled-reports');
drop function if exists public.send_scheduled_reports(timestamptz);
drop function if exists public.set_report_schedule(uuid, text);
drop function if exists public.next_report_run(text, timestamptz);
drop index if exists public.saved_reports_due_idx;
alter table public.saved_reports drop column last_notified_at, drop column next_run_at, drop column schedule;
```

## 35 profile details
Re-apply `export_my_data()` and `delete_my_account()` from migration 29 first, then:
```sql
drop table if exists public.profile_details;
drop function if exists public.can_read_profile_details(uuid);
```

## 36 seed Indian colleges
Removes only seeded colleges that nobody uses yet.
```sql
delete from public.colleges c
 where c.country = 'India' and c.slug <> 'orin-demo-college'
   and not exists (select 1 from public.profiles p where p.college_id = c.id)
   and not exists (select 1 from public.events e where e.college_id = c.id)
   and not exists (select 1 from public.college_admin_requests r where r.college_id = c.id);
```
Review the list before running it: it also matches any India college a platform admin added by hand.

## 37 more Indian colleges
Same approach as 36: removes only seeded colleges that nobody uses yet. Run the migration 36 statement; it covers these rows too.

## 38 change my college
```sql
drop function if exists public.change_my_college(uuid);
```
Colleges that students already switched stay as they are.

## 39 portfolio usernames and featured-event details
Re-apply `public_portfolio()` from migration 27 and `export_my_data()` and `delete_my_account()` from migration 35 first, then:
```sql
drop table if exists public.portfolio_items;
drop function if exists public.portfolio_user_by_username(text);
alter table public.portfolio_settings drop column username;
```
This deletes every username and every featured-event picture, description and link. Take a backup first. Old `/p/<user id>` links keep working either way.

## 40 NPS survey
Re-apply `export_my_data()` and `delete_my_account()` from migration 39 first, then:
```sql
drop function if exists public.admin_nps_summary();
drop function if exists public.nps_dismiss();
drop function if exists public.nps_submit(int, text);
drop function if exists public.nps_can_ask();
drop table if exists public.nps_prompt_state;
drop table if exists public.nps_responses;
```
This deletes every survey answer and comment. Take a backup first.
