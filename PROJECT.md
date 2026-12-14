# Orin

Web and Android app where colleges host events and manage each event from registration to certificates. Repo: `rootsolve12/Piqo`.

## Stack
- Web: React 19, Vite 8, TypeScript, Tailwind v4 (tokens in `src/index.css`), TanStack Query, react-router 8, react-hook-form + zod, Vitest, oxlint.
- Backend: Supabase only (Postgres + RLS, Auth, Edge Functions in `supabase/functions`). Project id `souvfrnagcarhysvsdlp`. No Firebase.
- Android: native Kotlin + Jetpack Compose in `android/`. No local SDK here; CI is the compiler.
- Hosting: Cloudflare Workers `orin` and `orin-staff`, auto-deployed from `main`.

## Commands
- `npm run dev` · `npm run build` · `npm run typecheck` · `npm run lint` · `npm test`
- `npm run test:db` runs every SQL rule test against local Postgres (`scripts/test-db.sh`).
- `npm run e2e` runs the Playwright suite in `e2e/` against a built preview.

## Layout
- `src/pages/<role>/` screens per role (student, organizer, college, admin, evaluate, staff, public). `src/features/<area>/` hold the API hooks and logic for each area.
- `src/index.css` holds all colour tokens; each role sets `data-shell` and the theme sets `data-theme` on `<html>`.
- `supabase/migrations/` numbered, append-only. Every migration gets a rollback note in `docs/rollback/`. Every rule gets a test in `supabase/tests/`.

## Conventions
- No semicolons, single quotes. Do not run prettier.
- Access rules live in RLS and security-definer functions, never only in the UI.
- Reads and writes go through `src/features/*/api.ts` hooks, not raw queries in components.
- Commits: `type(scope): what and why`, imperative, under 50 characters for the subject.

## Hard rules (ask first)
- Never read or touch the `rootsolve12/orin_application` repo.
- Never put a secret in the repo or in chat. Razorpay keys, the webhook secret, the Google client secret and SMTP passwords go only into Supabase dashboard fields. Only the public publishable Supabase key is committed.
- Do not invent data. Use `{{placeholder}}` for missing facts; label demo data as demo.
- Do not edit applied migrations; add a new one.
- `VITE_STAFF_HOST` stays off until the person confirms the staff redirect URL is allowed in Supabase Auth.

## Gotchas
- Android Google sign-in uses browser PKCE with redirect `app.orin://auth-callback`; that URL must be allowed in Supabase Auth.
- `create-payment` returns 503 until `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` exist as Supabase secrets; the webhook needs `RAZORPAY_WEBHOOK_SECRET`.
- The sandbox cannot reach `supabase.co`; apply migrations with the Supabase MCP, not the CLI.
- CI checks to wait for: `web`, `database`, `android`, `Workers Builds: orin`.
