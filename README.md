# Orin

Orin is one place for universities and colleges to host their events and run each one from draft to
certificates: approval, registration, rounds, shortlisting, results and certificates.

This repository holds the web app and the Supabase backend. A native Android app (Kotlin, Jetpack
Compose) comes later and talks to the same Supabase project.

## Stack

- React + Vite + TypeScript, Tailwind CSS v4, shadcn-style components on Radix
- React Router, TanStack Query, react-hook-form + zod, sonner
- Supabase: Auth, Postgres with Row Level Security, Storage, Realtime, Edge Functions

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm run dev
```

Apply the database migrations in `supabase/migrations` to your Supabase project, in order
(`supabase db push` with the Supabase CLI, or paste them into the SQL editor).

Then make yourself the first super admin in the SQL editor:

```sql
update public.profiles set role = 'super_admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Lint with oxlint (warnings fail) |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:db` | Apply every migration to a throwaway local Postgres and run the rule tests |

`npm run test:db` needs a local Postgres 16 and the usual `PGHOST`, `PGPORT`, `PGUSER` variables.
CI runs it against a Postgres service container.

## How the rules work

Everything about who can do what lives in the database, so the web app and the Android app can't
drift apart:

- **Roles**: `student`, `organizer`, `college_admin`, `super_admin` on `profiles.role`. Roles change
  only through approval functions; a guard trigger rejects role edits from clients.
- **Event lifecycle**: `draft → pending_approval → published → registration_closed → in_progress →
  completed → archived`, changed only through `transition_event_status`. Organizers submit, college
  admins approve.
- **Privileged actions** (approvals, revoking organizers, suspending colleges, moderation) are
  `SECURITY DEFINER` functions that write to `audit_log` and notify the people affected.
- **Row Level Security** is on for every table. Drafts are visible only to their organizers and the
  college's admins; registrations and submissions only to their owner and the event's organizers.

## Project layout

```
src/
  auth/         session, profile and route guards
  components/   shared components (StatusBadge, ResponsiveTable, EmptyState, Markdown, PageHeader)
  components/ui primitives (Button, Card, Input, Tabs, Skeleton)
  layouts/      one AppShell, re-skinned for students, college admins and super admins
  lib/          Supabase client, types, status colors, role routing
  pages/        pages by area: public, student, organizer, college, admin
supabase/
  migrations/   schema, functions and row level security
  tests/        local Supabase stub and database rule tests
```
