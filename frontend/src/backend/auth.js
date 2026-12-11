// Authentication on Supabase Auth. Returns a Firebase-like user shape ({ uid, email, displayName, photoURL })
// so the rest of the app is unchanged.
import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';

export const toUser = (u) => u && ({
  uid: u.id,
  email: u.email,
  displayName: u.user_metadata?.displayName || u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0],
  photoURL: u.user_metadata?.avatar_url || null,
});

/** Create an account. A profile row is created automatically by a database trigger. */
export const signUpWithEmail = async (email, password, displayName) => {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { displayName } } });
  if (error) throw error;
  if (!data.session) {
    const err = new Error('Check your email to confirm your account, then sign in.');
    err.code = 'confirm-email';
    throw err;
  }
  return toUser(data.user);
};

export const loginWithEmail = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return toUser(data.user);
};

export const loginWithGoogle = async () => {
  if (Capacitor.isNativePlatform()) {
    const { GoogleAuth } = await import('@codetrix-studio/capacitor-google-auth');
    GoogleAuth.initialize();
    const g = await GoogleAuth.signIn();
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: g.authentication.idToken });
    if (error) throw error;
    return toUser(data.user);
  }
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
  if (error) throw error;
  return null; // browser redirects to Google and back
};

export const logout = async () => { await supabase.auth.signOut(); };

export const resetPassword = async (email) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login` });
  if (error) throw error;
};

/** Subscribe to auth changes. Calls back with the user (or null). Returns an unsubscribe function. */
export const onAuthChange = (callback) => {
  let lastId;   // undefined = nothing reported yet
  const emit = (user) => {
    const id = user?.uid ?? null;
    if (id === lastId) return;            // ignore token refreshes and duplicate events
    lastId = id;
    callback(user || null);
  };
  supabase.auth.getSession().then(({ data }) => emit(toUser(data.session?.user)));
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
    emit(toUser(session?.user));
  });
  return () => data.subscription.unsubscribe();
};
