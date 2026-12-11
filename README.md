# Orin
Orin is a cross-platform academic event operating system that enables event discovery, registrations, assessments, team collaboration, submissions, certifications, analytics, and portfolio development through a unified student-centric ecosystem.

## Stack (all on free plans)
- **Frontend:** React + Vite (`frontend/`), wrapped for Android with Capacitor
- **Backend:** [Supabase](https://supabase.com) — Auth, Postgres (with Row Level Security), Storage, Realtime
- **Schema:** `supabase/schema.sql` (idempotent; safe to re-run)

## Run it
```bash
cd frontend
cp .env.example .env      # then fill in your Supabase URL + anon key
npm install
npm run dev
```

## First-time Supabase setup
1. Create a project at supabase.com and open **SQL Editor**.
2. Paste the contents of `supabase/schema.sql` and run it.
3. **Project Settings → API:** copy the *Project URL* and the *anon public key* into `frontend/.env`.
4. **Authentication → Providers:** email is on by default. For Google sign-in enable Google and add your OAuth client.
   For quicker testing, turn off *Confirm email* under Authentication → Sign In / Providers → Email.
5. Sign up in the app, then make yourself super admin in **SQL Editor**:
   ```sql
   update public.profiles set role = 'super_admin' where data->>'email' = 'you@example.com';
   ```

## Roles
| Role | Can do |
|------|--------|
| participant | Discover, register, submit, teams, certificates, portfolio |
| organizer | Create/manage own events, rounds, registrations, check-in, announcements, certificates |
| college_admin | Approve organizer requests for their college, organizer directory, college event monitor |
| super_admin | Approve college admins, all colleges (suspend), moderation queue, audit log |

Roles are enforced by database policies and triggers (see `supabase/schema.sql`), not just by the UI.
