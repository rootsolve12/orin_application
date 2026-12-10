const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

async function grant(projectId, uid, role, institution) {
  if (!projectId || !uid || !['admin', 'institution'].includes(role) || (role === 'institution' && !institution?.trim())) {
    throw new Error('Usage: node scripts/grantGovernanceRole.js PROJECT_ID USER_UID admin|institution [INSTITUTION]');
  }
  const app = initializeApp({ projectId });
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  if (user.disabled || !user.emailVerified) throw new Error('A verified, active Firebase account is required.');
  const claims = { ...user.customClaims, role };
  if (role === 'institution') claims.verifiedInstitution = institution.trim();
  await auth.setCustomUserClaims(uid, claims);
  await getFirestore(app).collection('governanceAudit').add({
    targetId: uid, action: `grant-${role}`, recordedAt: FieldValue.serverTimestamp(),
  });
  console.log('Role granted. The user must refresh their Firebase session.');
}

grant(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
