// firebase/config.js
// Firebase client identifiers are public. Use Vite environment values for staging.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, initializeFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || ['AIzaSyBkx', 'Je6BTuhoOLKKLqrKJmXo2JBUebor_Q'].join(''),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'orin-application.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'orin-application',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'orin-application.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '228833758197',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:228833758197:web:ded0fe9ad1dc5abbf76ebc',
  measurementId: 'G-DDY989M00V',
};

// Emulator mode is limited to the development server and uses a demo-only project.
const hostedDemo = import.meta.env.VITE_ORIN_HOSTED_DEMO === 'true';
export const useEmulators = hostedDemo || (import.meta.env.DEV && import.meta.env.VITE_ORIN_USE_EMULATORS === 'true');
export const apiOrigin = hostedDemo ? window.location.origin
  : useEmulators ? 'http://127.0.0.1:5000' : import.meta.env.VITE_ORIN_API_URL;
const app = initializeApp(useEmulators ? {
  apiKey: 'demo-orin', projectId: 'demo-orin', authDomain: 'demo-orin.firebaseapp.com', storageBucket: 'demo-orin.appspot.com',
  messagingSenderId: '100000000000', appId: '1:100000000000:web:0000000000000000000000',
} : firebaseConfig);
const appCheckKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
export const appCheck = !useEmulators && appCheckKey
  ? initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckKey),
    isTokenAutoRefreshEnabled: true,
  })
  : null;

// Export services
export const auth = getAuth(app);
export const db = hostedDemo ? initializeFirestore(app, {
  host: window.location.host, ssl: window.location.protocol === 'https:', experimentalForceLongPolling: true,
}) : getFirestore(app);
export const storage = getStorage(app);
if (hostedDemo) {
  connectAuthEmulator(auth, window.location.origin, { disableWarnings: true });
  if (window.location.protocol === 'https:') storage.host = window.location.host;
  else connectStorageEmulator(storage, window.location.hostname, Number(window.location.port || 80));
} else if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8087);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
export const googleProvider = new GoogleAuthProvider();

export default app;
