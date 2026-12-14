# 4. Threat map

Every way in, and how each one is covered. Version 1, 2026-12-11.

## 4.1 Where someone could get in
Website and Android app, then: sign-in, sign-up, forms and posts, file uploads, public pages (certificate check, portfolios, event pages), admin pages, and the database through the Supabase API.

## 4.2 Tested before launch
| Check | Result |
|---|---|
| Database rule tests (about 25 files: who can read, write, review, score, issue, revoke, suspend, delete) | Pass, run on every change in CI |
| Web type check, lint, 73 unit tests, production build | Pass in CI |
| Android build, unit tests and lint | Pass in CI. **Never run on a device** |
| Supabase security advisor | No errors. Warnings listed below |
| Penetration test by a person | **Not done** |
| Sign in as each role on the live project | **Not done** |

## 4.3 How risky each door is
| Door | Risk | What protects it | Tested |
|---|---|---|---|
| Sign-in / sign-up | High | Supabase Auth, email confirmation, consent, suspension screen. Needs CAPTCHA and rate limits switched on | Not by a pen test |
| Reading other people's data | High | Row-level security on every table; tested per role | Yes (database tests) |
| Changing a role or college | High | Database refuses client changes; approvals only | Yes |
| Admin actions (suspend, maintenance) | High | Super admin only inside the function; audit log | Yes |
| Posts, messages (script injection) | Medium | Markdown is sanitised | Yes (unit test) |
| File upload | Medium | Size and type limits, private buckets with row rules | Partly |
| Public certificate and portfolio pages | Medium | Return only chosen fields through functions; revoked shown as revoked | Yes |
| Anonymous-callable functions | Low–Medium | The advisor lists 38. They are the public pages and sign-in helpers; each is read-only and returns limited fields | Reviewed, not revoked |
| Spam / abuse (circles, support) | Medium | Suspension, moderation queue, event flags. No rate limits yet | Open |
| Denial of service | Medium | Relies on Supabase and the host | Open |

## 4.4 Known open risks
1. No penetration test yet.
2. Rate limits and CAPTCHA depend on dashboard settings not yet confirmed.
3. Maintenance mode is enforced by the apps only.
4. Nobody has signed in as each role on the live project.
