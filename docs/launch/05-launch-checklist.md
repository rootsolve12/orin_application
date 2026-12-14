# 5. Launch checklist

Proof that every protection was built, and who signs off. Tick each box with evidence before launch.

## 5.1 Before launch
| Item | Proof | Status |
|---|---|---|
| Security rules | Doc 1; database tests in CI | Built |
| Login rules | Doc 2; role tests in CI | Built, **not tried live** |
| Data rules | Doc 3; export and delete built and tested | Built |
| Threat map | Doc 4 | Written; **pen test not done** |
| Privacy policy, terms, cookie policy, refund policy, contact page | In the app at /privacy, /terms, /cookies, /refunds, /contact | Drafted; **lawyer review needed** |
| Consent at sign-up (terms, age 16+) | Checkboxes; time stored | Built |
| Deletion and data download | Settings, Privacy & data | Built |
| No cookies beyond sign-in session | Cookie policy | True |
| Business name, address, email on the contact page | Set `VITE_OPERATOR_NAME`, `VITE_OPERATOR_ADDRESS`, `VITE_CONTACT_EMAIL` | **Open** |
| Accessibility: contrast, keyboard, skip link, alt text | Contrast fixed (all checked pairs at least 4.5:1); skip link added; images decorative or captioned | Done; **screen-reader pass not done** |
| No fake reviews, no unsupported claims | App shows only real data; none invented | True |

## 5.2 Actions only you can do
- [ ] Supabase: turn on email confirmation, leaked-password protection, CAPTCHA, and review rate limits.
- [ ] Make the first super admin (sign up, then set `role = 'super_admin'` for that profile in the SQL editor).
- [ ] Set the three contact variables above and rebuild.
- [ ] Add security headers on the host.
- [ ] Have a lawyer review the policies.
- [ ] Sign in as a student, organizer, college admin and super admin on the live project and walk each role through its pages.
- [ ] Run the Android app on a device.
- [ ] Decide the judging rubric weights (defaults are in place).

## 5.3 Sign-off
Approved by builder: ______________________  Date: ____________

Approved by owner:   ______________________  Date: ____________
