# ORIN architecture and deployment

## Data ownership and API

Firebase Auth owns credentials, email verification, and role claims. Firestore owns application records. The former Node API used process-local demo storage and has been removed from the application. The single Node.js service uses the Firebase Admin SDK for trusted writes and delivers Android push notifications from a Firestore outbox. Firebase Auth, Firestore, Storage and Cloud Messaging are managed services shared by web and Android. Application Default Credentials belong to the runtime service account and must never be bundled into the web or Android clients.

| Data | Firestore location | Ownership and access |
| --- | --- | --- |
| Profile and organizer interest | `users/{uid}` | The user reads and edits their own profile. The signed-in directory returns a limited projection. Public portfolio publication is opt-in and excludes email and phone. Firebase Auth custom claims grant organizer access. |
| Event and lifecycle | `events/{eventId}` | Verified organizers can manage their own events. Active and published records are discoverable to authenticated users. The public API returns a limited projection and excludes campus-restricted events. |
| Registration and decision history | `events/{eventId}/registrations/{uid}` and its `decisions` subcollection | The participant and event organizer can read the registration. Only the backend writes it. Related count and profile event IDs update atomically. |
| Announcements and submissions | Event subcollections | Announcements remain direct Firestore writes. Project drafts, immutable finals, version history, organizer evaluations and published ranks are server-owned. |
| Teams, messages and communities | `teams`, `communities` and message subcollections | Team membership and invitations are server-owned. Members can read team records, post their own messages, and edit tasks, links, and the vault. Community rules require a separate production review. |
| Credential and notification | `certificates/{id}`, `users/{uid}/notifications/{id}` | Users read their records. The backend issues and revokes ORIN credentials and writes notices. Users may keep self-reported manual entries. |
| Organizer access decision | `organizerAccessAudit/{uid}` | Trusted operator script writes approval records. |

`POST /api/firebase-registrations/:eventId` takes a verified Firebase ID token and a JSON object with `consent: true` and `registrationData`. Both clients use the same endpoint. A successful first request returns 201, a duplicate returns the existing status with 200, and closed or full events return 409. Pending and approved registrations reserve seats. Events with the waitlist enabled accept eligible students into a first-come waitlist when full. Rejection and cancellation release a seat and move the oldest eligible waitlist entry to pending organizer approval while registration is open. Students can cancel from the event timeline before the deadline if they have not checked in. Older events default to rejecting requests when full. A legacy date-only deadline ends at midnight UTC after the specified date. Firestore timestamps and ISO dates with explicit offsets are supported. Invalid or missing deadlines close registration. Campus-restricted entries require the trusted Auth custom claim `verifiedInstitution` to match the hosting college. After reviewing affiliation, an operator can run `node scripts/verifyInstitution.js PROJECT_ID USER_UID "INSTITUTION NAME"`. Self-entered profile text grants no eligibility.

`POST /api/registration-review/:eventId/:userId` accepts `status` or `action: "check-in"`. It verifies the Firebase ID token, the configured web App Check application ID, verified email, organizer claim, and event ownership. Registration decisions and manual attendance are recorded transactionally with audit entries. This is application-level attestation, and a valid web token should be treated as a credential until it expires.

`POST /api/credentials/:eventId/:userId/issue` and `POST /api/credentials/:id/revoke` use the same privileged authorization. Issuance requires an approved, checked-in participant and a completed event. Issuing the same registration twice returns the same credential. `GET /api/credentials/:id` and `GET /api/credentials/:id/pdf` return a minimal public projection and a PDF with a QR code when the credential is active. Older certificates were written under different rules and need provenance verification before they can be reissued as verified records.

## Staging and production deployment

1. Register the web and native apps in the same Firebase project. Enable Email/Password and Google where used and configure authorized domains for Auth. Enable reCAPTCHA Enterprise App Check for the web app.
2. Configure the Node runtime with least-privilege Application Default Credentials, `GOOGLE_CLOUD_PROJECT`, exact `CORS_ALLOWED_ORIGINS`, the registered web `ORIN_WEB_FIREBASE_APP_ID`, and the canonical HTTPS `ORIN_PUBLIC_WEB_URL` used in credential PDFs. Place the API behind HTTPS.
3. Configure `VITE_ORIN_API_URL`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, and all `VITE_FIREBASE_*` values on the frontend host. Use the Firebase Android configuration and HTTPS API origin for APK builds.
4. Review users whose legacy Firestore profile says `role: organizer`. Treat that field as untrusted and reapprove verified organizers individually. An authorized operator can run `node scripts/approveOrganizer.js PROJECT_ID USER_UID` from `backend`. The user must refresh the session afterward. Bootstrap institution and administrator accounts with `node scripts/grantGovernanceRole.js PROJECT_ID USER_UID admin|institution [INSTITUTION]`.
5. Apply Firestore rules and indexes to staging with `firebase deploy --only firestore,storage --project STAGING_PROJECT_ID`. Verify legacy dates and counters on staged data. Coordinate the frontend, API, native release, and rules rollout before applying it to production. Older clients write registration directly and need the new client to submit requests.

### Cloud Run option for the existing Node API

Use Cloud Run when ORIN needs a host for its Node API. If ORIN already uses Cloud Run, use the existing service name and region so the deploy updates that service and keeps its URL.

Sign in with `gcloud auth login` using a deployer that can build and deploy a Cloud Run service and act as its runtime service account. The target project needs Cloud Run, Cloud Build, and Artifact Registry enabled. Supply a dedicated runtime service account with Firestore access and the Firebase Auth, App Check, Storage, or Messaging permissions required by the features enabled for that deployment. Cloud Run supplies Application Default Credentials through this identity.

Run from the release checkout with Bash, or Git Bash on Windows. Each argument in angle brackets is a value to replace.

```bash
bash backend/scripts/deployCloudRun.sh <firebase-project-id> <region> <runtime-service-account-email> <firebase-web-app-id> <https-web-origin> <service-name>
```

The service accepts HTTPS requests from the web and Android clients. The API continues to check Firebase identity and App Check on protected operations. The deploy script checks `/health` and a Firestore-backed read through `/api/public-events`, then prints the `VITE_ORIN_API_URL` value for the frontend build. Set that origin in `frontend/.env.local` or your frontend hosting environment before building. Deploy the frontend and Firestore rules from the same release to complete the rollout.

## Feature completion

| Area | Status in this branch |
| --- | --- |
| Public landing page, responsive layouts, reduced motion | Implemented. Event previews show actual published records when the API is configured. |
| Firebase sign-in and organizer onboarding | Email and Google paths on web, email sign-in on Android, email verification, organizer request, and trusted operator approval. Verified institution claim and recent-sign-in account export are available. Users can submit deletion requests for operator review. Automated erasure and team-content export remain open. |
| Discovery, registration and status | Shared Firebase-backed API, transactional capacity and duplicate handling, controls for web approval, and native status updates. Team workspace enrollment is implemented separately from event registration. Opt-in waitlist promotion and participant cancellation are implemented. User-facing configurable forms remain open. |
| Native Android | Independent Compose screens for sign-in, search, registration, journey, credentials, settings and organizer announcements. Native QR camera scanning, the system file picker, and initial Compose UI coverage are present. Opt-in FCM is implemented, with physical-device verification and broader offline behavior still open. |
| Attendance and credentials | Web manual check-in and short-lived QR passes scanned by native organizers. Credential issuance, revocation, verification and downloadable PDFs are implemented. Certificate templates remain open. |
| Collaboration, submissions and results | Transactional team create/join/leave/disband with member-only access. Android supports standalone team creation, invite joins and chat. Web drafts, locked submissions, private file access, organizer grading, and deterministic ranks are implemented. The evaluator workspace supports assigned projects, scoring, feedback and conflict reporting. Android students can attach project files and finalize a submission. Weighted rubrics, moderation and evaluator drafts remain open. The simulated assessment editor was removed. |
| Institution and admin workspaces | Web-only organizer review, institution-scoped event oversight, account suspension/restoration, event pause, support ticket closure and an audit trail. Institution profile editing, analytics and bulk moderation remain open. |
| Security and cross-platform release | Firebase emulator tests cover the new registration path and direct-write restrictions. Live App Check, connected Android testing, comprehensive storage/rules audit and release sign-off remain open. |

The [62-screen delivery matrix](feature-matrix.md) records the detailed specification gaps. See the [Google Play checklist](play-store/release-checklist.md) for the Android release gates.

The validation workflow uploads reports, an APK when built, and audit output. Treat passing smoke checks as evidence for the paths they exercise.
