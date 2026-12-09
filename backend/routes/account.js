const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const router = express.Router();

router.use(async (req, res, next) => {
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.status(401).json({ message: 'Sign in to manage your account.' });
  const app = getApps()[0] ?? initializeApp();
  try {
    const actor = await getAuth(app).verifyIdToken(bearer[1], true);
    const age = Date.now() / 1000 - actor.auth_time;
    if (!Number.isFinite(age) || age > 300) {
      return res.status(403).json({ message: 'Sign out and sign in again to confirm your identity.' });
    }
    req.account = { actor, db: getFirestore(app) };
  } catch {
    return res.status(401).json({ message: 'Sign in to manage your account.' });
  }
  return next();
});

router.post('/export', async (req, res) => {
  const { actor, db } = req.account;
  const profile = db.collection('users').doc(actor.uid);
  const [user, bookmarks, notifications, certificates, achievements, tickets] = await Promise.all([
    profile.get(), profile.collection('bookmarks').get(), profile.collection('notifications').get(),
    db.collection('certificates').where('userId', '==', actor.uid).get(),
    db.collection('achievements').where('userId', '==', actor.uid).get(),
    db.collection('tickets').where('userId', '==', actor.uid).get(),
  ]);
  const eventIds = user.get('registeredEvents') ?? [];
  const read = snapshot => snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  const records = [];

  for (let offset = 0; offset < eventIds.length; offset += 50) {
    const ids = eventIds.slice(offset, offset + 50).filter(id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id));
    if (!ids.length) continue;
    const references = ids.flatMap(id => {
      const event = db.collection('events').doc(id);
      return ['registrations', 'submissions', 'results'].map(collection => event.collection(collection).doc(actor.uid));
    });
    for (const doc of await db.getAll(...references)) {
      if (doc.exists) records.push({ path: doc.ref.path, ...doc.data() });
    }
  }
  return res.attachment('orin-account-data.json').json({
    exportedAt: new Date().toISOString(),
    account: { uid: actor.uid, email: actor.email, emailVerified: actor.email_verified },
    profile: user.data() ?? null,
    bookmarks: read(bookmarks), notifications: read(notifications),
    certificates: read(certificates), achievements: read(achievements), tickets: read(tickets), records,
  });
});

router.post('/deletion-request', async (req, res) => {
  const { actor, db } = req.account;
  const ref = db.collection('privacyRequests').doc(actor.uid);
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) return;
    tx.create(ref, {
      userId: actor.uid, email: actor.email ?? null, type: 'Account deletion',
      status: 'Requested', requestedAt: FieldValue.serverTimestamp(),
    });
  });
  return res.status(202).json({ status: 'Requested' });
});

module.exports = router;
