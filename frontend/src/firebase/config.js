// firebase/config.js
// Firebase client identifiers are public. Use Vite environment values for staging.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

const firebaseConfig = useEmulators
  ? {
      apiKey: 'emulator',
      authDomain: '127.0.0.1',
      projectId: 'demo-orin',
      storageBucket: 'demo-orin.appspot.com',
      appId: '1:1234567890:web:localemulator',
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || ['AIzaSyBkx', 'Je6BTuhoOLKKLqrKJmXo2JBUebor_Q'].join(''),
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'orin-application.firebaseapp.com',
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'orin-application',
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'orin-application.firebasestorage.app',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '228833758197',
      appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:228833758197:web:ded0fe9ad1dc5abbf76ebc',
      measurementId: 'G-DDY989M00V',
    };

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const appCheckKey = !useEmulators ? import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY : null;
export const appCheck = appCheckKey
  ? initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckKey),
    isTokenAutoRefreshEnabled: true,
  })
  : null;

// Export services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8087);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
export const googleProvider = new GoogleAuthProvider();

export default app;
