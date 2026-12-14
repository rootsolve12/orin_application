# 2. Login rules

Who gets in, how, and what each person can see. Version 1, 2026-12-11.

## 2.1 Who signs in
Four roles, one login each: **student**, **organizer**, **college admin**, **super admin**. Judges are students or organizers assigned to an event. Sign in with email and password, with a one-time code emailed to them, or with Google (needs Google credentials set up in Supabase; Open).

## 2.2 How long they stay signed in
Supabase issues a short-lived access token that refreshes itself while the person keeps using Orin. Signing out ends it. The app has no separate idle timer. **Open:** if you want "signed out after 30 minutes of no activity", it must be added and the Supabase session settings changed; today it does not do that.

- Passwords: at least 8 characters (screen), enforced again by Supabase. **Open:** raise the minimum and turn on leaked-password protection in the Supabase dashboard.
- Email confirmation: the app handles it (it asks the person to check their inbox), but whether it is required is a Supabase dashboard setting. **Open:** confirm it is on.
- New accounts must accept the Terms and Privacy policy and confirm they are 16 or older. The time is stored on the profile.
- Suspended accounts see a "suspended" screen and cannot act. Only a super admin can suspend or restore.

## 2.3 What each person can see
| | Student | Organizer | College admin | Super admin |
|---|---|---|---|---|
| Own profile, registrations, certificates | Yes | Yes | Yes | Yes |
| Events of their college | Browse | Run their own | All of their college | All |
| Other students' details | No | Only those registered to their events | Students of their college | Through admin tools, logged |
| Scores and judging | Own feedback only | Their events | Their college's events | Audit only |
| Platform controls, suspensions, health | No | No | No | Yes |

Becoming an organizer or college admin needs approval. A role can never be changed from the app by the person themselves; the database refuses it.
Every sensitive admin action is written to the audit log.
