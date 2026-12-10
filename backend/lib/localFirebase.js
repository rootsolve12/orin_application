const isLoopback = host => /^(127\.0\.0\.1|localhost):\d+$/.test(host ?? '');

function useLocalFirebase(env = process.env) {
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT;
  return env.NODE_ENV !== 'production' && env.ORIN_LOCAL_EMULATORS === 'true' && project === 'demo-orin' &&
    isLoopback(env.FIREBASE_AUTH_EMULATOR_HOST) && isLoopback(env.FIRESTORE_EMULATOR_HOST) &&
    isLoopback(env.FIREBASE_STORAGE_EMULATOR_HOST);
}

module.exports = { useLocalFirebase, localAppCheckToken: 'orin-local-emulator' };
