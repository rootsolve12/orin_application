# Google Play release checklist

Policy reviewed 10 December 2026.

| Gate | Status |
| --- | --- |
| Target API | New submissions and phone app updates target API 36. ORIN's stable application ID is `com.orin.mobile` and its minimum SDK is 26. [Target API policy](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) |
| App Bundle and signing | Generate the release AAB with the operator's Play upload key. Use Play App Signing for distribution. Debug and unsigned builds are test artifacts. [App signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en) |
| Versioning | Set a new, increasing `orinVersionCode` for every uploaded bundle and set the displayed `orinVersionName`. |
| Listing and visuals | Listing copy and feature graphic are in this directory. Capture genuine screenshots after staging setup. [Preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) |
| Data safety | Confirm collection, purposes, retention, sharing, encryption and erasure against the deployed configuration and its SDKs before submitting the declaration. [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) |
| Account deletion | Android Settings and the public `/account-deletion` route accept deletion requests. An operator must establish and verify actual erasure, retained record exceptions and response times before claiming policy compliance. [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) |
| Permissions | Camera is for organizer QR check-in. Android's system file picker limits project file access to the selected files. Notification permission is requested only when the user turns on push. Verify these in the release APK. |
| Content rating and audience | The publisher must complete the rating and target audience questionnaires. Validate reporting, blocking, moderation, and review procedures for user-generated content before launch. |
| Testing access | Eligible personal developer accounts created after 13 November 2023 need at least 12 testers continuously opted in for 14 days before applying for production access. Confirm applicability in Play Console. [Closed testing](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) |
| Stability and accessibility | Complete Android 16 connected tests, production-connected device testing, Play pre-launch reports and crash/ANR monitoring. |
| Publication | Requires publisher authorization and Play Console access. |

## Build a signed release

1. Place the genuine Firebase configuration for `com.orin.mobile` at `android/app/google-services.json` through the secured build environment.
2. Supply `ORIN_UPLOAD_KEYSTORE`, `ORIN_UPLOAD_STORE_PASSWORD`, `ORIN_UPLOAD_KEY_ALIAS`, and `ORIN_UPLOAD_KEY_PASSWORD` through a secret manager. Set `ORIN_UPLOAD_KEYSTORE` to a secure local file path. Avoid operational secrets in Git and shell history.
3. From `android`, run `gradle :app:bundleRelease -PorinApiUrl=https://your-api.example -PorinVersionCode=2 -PorinVersionName=1.0.0` with the actual release origin and version. The output is `app/build/outputs/bundle/release/app-release.aab`.
4. Verify the bundle signature with `jarsigner -verify -strict`, install a test build generated from it, and exercise the full staging journey before Play submission.

For Android push, set `ORIN_PUSH_ENABLED=true` on the Node.js backend, keep one or more service instances running, and grant its service account Firebase Cloud Messaging send access. Verify that only the intended account receives registration and credential notices on a physical phone. The emulator build does not use live FCM.
