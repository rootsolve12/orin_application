# 3. Data rules

What Orin keeps, and for how long. Version 1, 2026-12-11. Draft: have a lawyer review before launch.

## 3.1 What it keeps
| Data | Why | Who can see it |
|---|---|---|
| Name, email, college, department | Run events, issue certificates | The person, their college admins, organizers of events they join |
| Profile, bio, skills, portfolio | The person's own showcase | Public only for what the person switches on |
| Registrations, teams, submissions | Run the event | Team, organizers, judges (without names) |
| Scores, feedback | Results | Organizers, and the student for their own |
| Certificates, achievements | Proof | Public through the certificate code, and portfolio if switched on |
| Messages (teams, circles), support tickets | The features | Members of that space; platform admins for tickets |
| Notifications | Alerts | The person |

Orin does **not** store: card numbers, bank details, government ID, or tax numbers. Entry fees for paid events are collected by Razorpay, so the app only stores whether a payment was received and its reference. It has no advertising or analytics trackers.

## 3.2 How long
Until the person deletes their account. Notification and view records are operational and are cleared with the account. **Open:** decide whether to purge old notifications automatically.

## 3.3 People's rights (built)
- **Download your data**: Settings, Privacy & data. A JSON file of everything the person owns.
- **Delete your account**: same page. Personal records are removed. If the person wrote posts or messages that others still use, the account is stripped of every personal detail (name, email, bio, avatar, college, sign-in) and the content stays as "Deleted user".
- Consent for terms and age is recorded with a time at sign-up (and at first setup for Google sign-in).

## 3.4 By country
This table is a starting point, not legal advice.

| Place | Law | What Orin already does | What a lawyer should confirm |
|---|---|---|---|
| India | DPDP Act 2023 | Consent, access, deletion, minimum data | Grievance contact, rules for under-18s, notice wording |
| European Union | GDPR | Consent record, export, deletion, no trackers | Legal basis wording, data-processor agreement with Supabase, data transfer terms |
| United Kingdom | UK GDPR | Same as above | Same as above |
| United States | State laws such as CCPA | No sale of data, deletion | Whether any state threshold applies |

Orin accepts people aged 16 and over. If younger students must be allowed, parental consent has to be built first.

Where the data is stored: the Supabase project is in **ap-south-1 (Mumbai)**.
