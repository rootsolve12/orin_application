# Orin build status

## How the work is stacked

The work was built as a chain of 44 small pull requests, each based on the one before it, so each can be reviewed alone. The `release-candidate` branch is the whole chain plus the two side branches (#31 impact report and #39 circle upvotes) merged in, and its pull request into `main` is the one to merge. Merging it supersedes the chain, so close the small pull requests afterwards.

| Range | What it covers |
| --- | --- |
| #1 to #6 | Foundation, student, organizer, college admin and super admin features |
| #7 to #14 | Atlas design system and student screens |
| #15 to #18 | Organizer, evaluator, college and admin screens |
| #19 | System states, Terms and Privacy drafts, unsaved-changes guard |
| #20 to #30, #32, #33 | Native Android app (Kotlin, Jetpack Compose) |
| #31 | Printable organizer impact report |
| #34 | This handover document and database hardening (migration 21) |
| #35 | Certificate designer |
| #36 | Departments |
| #37 | Verify page: signatory and revoked banner |
| #38 | Platform controls: suspension, maintenance mode, feature flags |
| #39 | Android: circle upvotes and replies |
| #40 | Academic achievements |
| #41 | Report builder |
| #42 | System health |
| #43 | Verified achievements on portfolios (migration 27) |
| #44 | Android: maintenance mode, suspension and feature flags |

## Set up

1. Web: copy `.env.example` to `.env` and fill in the Supabase URL and publishable key. Run `npm ci`, then `npm run dev`.
2. Database: migrations 01 to 26 are applied to the live Supabase project `souvfrnagcarhysvsdlp`. For a new project, run every file in `supabase/migrations/` in order. Create the first super admin by signing up, then setting `role = 'super_admin'` on that profile in the SQL editor.
3. Android: set `supabaseUrl` and `supabaseKey` in `android/gradle.properties` (or pass `-P`), then run `./gradlew assembleDebug` from `android/`.

## What has been checked

- Web: typecheck, lint, unit tests and build run in CI on every pull request.
- Database: every rule has a SQL test run in CI against Postgres 16.
- Android: CI builds the debug APK, runs lint and JVM unit tests. **It has not been run on a device or emulator.**
- The live Supabase project has the full schema with row-level security on every table, and the security advisor shows no errors. The remaining warnings are about security-definer functions that are callable on purpose, or by roles that don't need them. Nobody has signed in as each role against the live project yet.
- The reminder job (every 15 minutes) is scheduled on the live project and its last run succeeded.

## Not built

Updated 12 Dec 2026. Earlier entries that have since shipped (mentor queue, trust page, scheduled report exports, verified achievements on portfolios, feature flags and maintenance mode on Android, Google sign-in on Android) are removed.

- The coding assessment (needs a backend design)
- Paying a fee inside the Android app. Android shows the fee and the registration; payment happens on the web.
- Razorpay is off until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are set as Supabase secrets
- Terms and Privacy text is placeholder and needs legal review
- The six judging rubric factors are still the atlas defaults and need your confirmation
- Android has not been run on a device or emulator; CI builds it, and the newest student screens (profile edit, change college, Home cards) exist on web only
- The staff host (`VITE_STAFF_HOST`) stays off until the staff redirect URL is allowed in Supabase Auth

## Legal and privacy pass
- Sign-up and first setup record consent to the Terms and Privacy policy and confirmation of age 16+. Migration 29.
- Settings, Privacy & data: download your data, delete your account (removed outright, or stripped to "Deleted user" where others rely on the content).
- Pages: /terms, /privacy, /cookies, /refunds, /contact. Contact details come from `VITE_OPERATOR_NAME`, `VITE_OPERATOR_ADDRESS`, `VITE_CONTACT_EMAIL`; nothing is invented. All text is draft until a lawyer reviews it.
- Accessibility: three failing contrast pairs fixed, skip-to-content link added.
- Five launch documents in `docs/launch/`.

## One-time codes (OTP)
- Forgot password is also by code on web (/forgot-password) and Android: email, code, then a new password.
- Web sign-up asks for the emailed code to finish creating the account; sign-in has "Email me a code instead". Android sign-in has the same. Codes are verified by Supabase Auth (`verifyOtp`, `/auth/v1/verify`).
- Needs dashboard settings, see `docs/launch/supabase-dashboard-setup.md`. Until the email templates include the code, emails still carry only a link.
- The web app is connected to the live project through the committed `.env` (used by `npm run dev` and `npm run build`; a local `.env.local` overrides it); Android through `android/gradle.properties`. Both hold only the public (publishable) key.

## Hosting on Cloudflare
`wrangler.jsonc` deploys `dist` as static assets with single-page-app fallback. In the Cloudflare dashboard (Workers Builds): project/Worker name `orin`, build command `npm run build`, deploy command `npx wrangler deploy`.

## Landing page
New public landing page at `/`, built to the landing page design brief: dark flat theme, Geist only, named text styles, floating nav with a full height mobile menu, scroll reveals and a word by word tagline reveal (IntersectionObserver, reduced motion respected), Phosphor icons. Copy and content live in `src/features/landing/content.ts`. Only true statements about the product are used. Three things are marked placeholders on purpose: the customer story (`{{testimonial}}` block), the price (`{{price}}` in the FAQ), and the og:image address, which should be set to the final web address.

## Paid events

Events can be Free or Paid (fee in rupees). Registrations carry a payment status (not required, awaiting, paid, refunded). Payment changes happen only through server functions or organizer actions; a paid registration cannot be approved until paid. Razorpay checkout is wired through two edge functions in `supabase/functions` and stays inactive until the keys are added. See `docs/launch/payments-setup.md`. Android does not show paid events yet.
