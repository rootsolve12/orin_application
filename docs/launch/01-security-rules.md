# 1. Security rules

What Orin accepts, blocks and keeps secret. Version 1, 2026-12-11. Status marks: **Done** is in the code and tested, **Open** needs a person.

## 1.1 What people can type in

| Field | Rule | Where enforced | Status |
|---|---|---|---|
| Names, titles, bios | Length limits (for example name 120, bio 2,000) | Database `check` constraints | Done |
| Descriptions and posts | Rendered as safe Markdown; scripts and raw HTML are stripped | `Markdown` component, unit-tested | Done |
| Uploads | Avatars: png, jpeg, webp, 2 MB. Certificates: pdf or png, 5 MB. Submissions: 25 MB | Storage bucket limits | Done |
| Forms | Checked in the browser with zod and again by the database | Both | Done |

## 1.2 Secrets
- The web app and the Android app hold only the Supabase **publishable** key. Nothing in either app can bypass the database rules. Done.
- No service-role key, password or private key is in the repository (searched `src/` and `android/`). Done.
- Passwords are stored and hashed by Supabase Auth. Orin never sees or stores them. Done.
- Android: `allowBackup="false"`, so sign-in data is not copied into device backups. Done.

## 1.3 Also required
- [x] Every one of the 50+ tables has row-level security on (checked with the Supabase advisor).
- [x] Every rule that matters (who may register, review, score, issue, revoke, suspend) lives in the database, not in the app.
- [x] Privileged functions check `auth.uid()` and role inside the function; trigger-only functions have execute revoked.
- [x] Suspended accounts cannot register, post or message (database triggers).
- [ ] **Open:** HTTPS and security headers (Content-Security-Policy, X-Frame-Options, Referrer-Policy) are set by whoever hosts the web app. Set them when the host is chosen.
- [ ] **Open:** Supabase dashboard settings: leaked-password protection, email confirmation on, and CAPTCHA on sign-up. See the launch checklist.
- [ ] **Open:** Dependency updates monthly (`npm audit`, Gradle updates).

Known limit: maintenance mode and the Circles/Careers switches are enforced by the apps, not the database.
