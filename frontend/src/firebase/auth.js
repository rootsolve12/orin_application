// firebase/auth.js
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider } from './config';

/**
 * Create a new user with email & password, then
 * create their Firestore user document.
 */
export const signUpWithEmail = async (email, password, displayName) => {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;

  // Update display name in Firebase Auth
  await updateProfile(user, { displayName });

  // Create Firestore user document
  await ensureUserProfile(user, displayName);
  await sendEmailVerification(user);
  return user;
};

export async function ensureUserProfile(user, displayName = user.displayName) {
  const profile = doc(db, 'users', user.uid);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(profile);
    if (snapshot.exists()) {
      if (displayName && !snapshot.get('displayName')) tx.update(profile, { displayName });
      return;
    }
    tx.set(profile, {
      photoURL: user.photoURL,
      uid: user.uid,
      email: user.email,
      displayName,
      role: 'participant',
      createdAt: serverTimestamp(),
      onboardingComplete: false,
      skills: [],
      eventsJoined: 0,
      certificates: 0,
      communities: 0,
      skillsEarned: 0,
    });
  });
}

/**
 * Sign in with email & password.
 */
export const loginWithEmail = async (email, password) => {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
};

/**
 * Sign in with Google popup.
 * Creates user doc on first sign-in.
 */
export const loginWithGoogle = async () => {
  const userCredential = await signInWithPopup(auth, googleProvider);
  const user = userCredential.user;

  await ensureUserProfile(user);
  return user;
};

/**
 * Sign out.
 */
export const logout = async () => {
  await signOut(auth);
};

/**
 * Send a password reset email.
 */
export const resetPassword = async (email) => {
  await sendPasswordResetEmail(auth, email);
};

/**
 * Subscribe to auth state changes.
 * Returns unsubscribe function.
 */
export const onAuthChange = (callback) => {
  return onAuthStateChanged(auth, callback);
};
