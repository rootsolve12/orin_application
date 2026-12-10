const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

async function approve(projectId, uid) {
  if (!projectId || !uid) throw new Error('Usage: node scripts/approveOrganizer.js PROJECT_ID USER_UID');
  const app = initializeApp({ projectId });
  const auth = getAuth(app);
  const db = getFirestore(app);
  const [user, profile] = await Promise.all([
    auth.getUser(uid),
    db.collection('users').doc(uid).get(),
  ]);
  if (!user.emailVerified || user.disabled || !profile.exists || profile.get('organizerInterest') !== true) {
    throw new Error('A verified, active user with an organizer request is required.');
  }
  const claims = user.customClaims ?? {};
  if (claims.role && !['participant', 'organizer'].includes(claims.role)) {
    throw new Error('The account already has a different privileged role.');
  }
  await auth.setCustomUserClaims(uid, { ...claims, role: 'organizer' });
  await db.collection('organizerAccessAudit').doc(uid).set({
    userId: uid, approvedAt: FieldValue.serverTimestamp(), status: 'Approved',
  }, { merge: true });
  console.log('Organizer access approved. The user must refresh their Firebase session.');
}

approve(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
