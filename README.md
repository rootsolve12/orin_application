# ORIN

ORIN is an academic event application with a React/Vite frontend, an independent Kotlin/Compose Android client, and a Node API. Firebase Authentication and Firestore are shared by both clients.

## Run the local demo

Use Node 22.12 or newer and Java 21. From the repository root, install the dependencies and start the demo.

```sh
npm ci --prefix backend
npm ci --prefix frontend
npx --yes firebase-tools@15.38.1 emulators:exec --project demo-orin --only auth,firestore,storage "node backend/scripts/localDemo.js"
```

Open <http://127.0.0.1:5173>. Sign in as any of the following test users with the local password `OrinDemo!2026`.

| Account | Workspace |
| --- | --- |
| `student@orin.example` | Registered student with an open submission round |
| `organizer@orin.example` | Event owner and command center |
| `evaluator@orin.example` | Assigned project review at `/evaluator` |
| `college@orin.example` | College Admin |
| `admin@orin.example` | Super Admin |

The launcher listens on loopback and writes only to the local `demo-orin` Firebase project. Press Ctrl+C to stop the demo.

## Local development

Use Node 22.12 or newer, Java 21 for Firebase emulators, and Android SDK 36 plus Gradle 8.11.1 for Android.

1. Run `npm ci` in `frontend`, `backend`, and any test runner you need.
2. Copy the frontend and backend `.env.example` files into `.env.local` and `.env` in their respective directories. For integrated testing use a staging Firebase project with Email/Password and Google providers, Firestore, and Storage. Set all web Firebase identifiers together. The existing web project identifiers remain the default for development compatibility.
3. Run `node server.js` from `backend`. For staging or production the backend needs Application Default Credentials and explicit project selection. Start the frontend with `npm run dev`.
4. For Android, register the application ID `com.orin.mobile` in the same Firebase project and place its configuration at `android/app/google-services.json`. From `android`, run `gradle :app:assembleDebug -PorinApiUrl=https://your-staging-api.example`. Install `app/build/outputs/apk/debug/app-debug.apk` on a device with `adb install -r`. The backend URL must be an HTTPS origin reachable by the device.

The browser can also use the isolated Firebase demo project for sign-in and Firestore UI development. Start the emulators with `npx --yes firebase-tools@15.38.1 emulators:start --project demo-orin --only auth,firestore,storage`, then run `VITE_ORIN_USE_EMULATORS=true npm run dev` in `frontend`. Web API actions that require App Check use the configured staging environment or the backend integration tests.

## Validation

- Web static checks and build: `cd frontend && npm run lint && npm run build`.
- Firebase API, rules, and transactions: from the repository root run `ORIN_FIREBASE_INTEGRATION=true npx --yes firebase-tools@15.38.1 emulators:exec --project demo-orin --only auth,firestore,storage 'cd backend && npm test'`.
- Selenium: run the frontend, then `cd selenium-testing && APP_URL=http://127.0.0.1:5173 HEADLESS=true npm run test:ci`.
- Android QA: build with `-PorinUseEmulators=true`, start an Android emulator, and run `npx --yes firebase-tools@15.38.1 emulators:exec --project demo-orin --only auth,firestore,storage 'cd appium-testing && bash run-emulator-tests.sh'` from the repository root. The CI emulator APK connects only to the isolated emulator setup. For native register and team flows, also start the Node API with the Firebase emulator environment variables and GCLOUD_PROJECT=demo-orin.
- Performance smoke: start the Node API and run `k6 run --summary-export=k6-summary.json load-testing/master-load.js`. This exercises HTTP health and latency, not registration throughput.

See [architecture, configuration and feature status](docs/production-foundation.md) and [competitor comparison](docs/competitor-benchmark.md). Branch validation and downloadable CI artifacts are associated with [PR #2](https://github.com/rootsolve12/orin_application/pull/2).
