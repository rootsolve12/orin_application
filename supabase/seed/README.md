# Seed data

These scripts are not migrations and nothing runs them automatically.

| File | What it does |
|---|---|
| `live_events.sql` | Adds two live events to the college of the earliest organizer or college admin: **Winter Build Day 2026** (in person) and **Code & Quiz Sprint 2026** (online). Each has a banner, gallery, tracks, rewards, rules, schedule, FAQs, contacts, three rounds, scoring rubrics and announcements. The online one has a timed 5-question quiz. Safe to run again; it moves the dates forward to now. |
| `join_live_events.sql` | Optional. Registers and approves one person (by email) on both events, so the live screens can be tried. Live events are closed to new sign-ups. |
| `remove_live_events.sql` | Removes both events and everything attached to them. |

Run them in the Supabase SQL editor as the project owner. The banners are in `public/events/`.
Test: `supabase/tests/live_events_seed_test.sql`.
