const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

async function verifyInstitution(projectId, uid, institution) {
  const name = institution?.trim();
  if (!projectId || !uid || !name || name.length > 150) {
    throw new Error('Usage: node scripts/verifyInstitution.js PROJECT_ID USER_UID "VERIFIED INSTITUTION"');
  }
  const app = initializeApp({ projectId });
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  if (!user.emailVerified || user.disabled) throw new Error('A verified, active Firebase account is required.');
  await auth.setCustomUserClaims(uid, { ...user.customClaims, verifiedInstitution: name });
  await getFirestore(app).collection('institutionVerificationAudit').doc(uid).set({
    userId: uid, institution: name, verifiedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  console.log('Institution verified. The user must refresh their Firebase session.');
}

verifyInstitution(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
