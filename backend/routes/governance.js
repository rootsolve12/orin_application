const express = require('express');
const { getApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue } = require('firebase-admin/firestore');
const { requireWebSession } = require('../middleware/webSession');

const router = express.Router();

router.use(requireWebSession, (req, res, next) => {
  const { actor } = req.orin;
  if (actor.role !== 'admin' && !(actor.role === 'institution' && typeof actor.verifiedInstitution === 'string')) {
    return res.status(403).json({ message: 'Governance access required.' });
  }
  return next();
});

function audit(db, actorId, data) {
  return db.collection('governanceAudit').add({ actorId, ...data, recordedAt: FieldValue.serverTimestamp() });
}

router.post('/overview', async (req, res) => {
  const { db, actor } = req.orin;
  const administrator = actor.role === 'admin';
  const auth = getAuth(getApp());
  const eventSource = administrator ? db.collection('events')
    : db.collection('events').where('institutionScope', '==', actor.verifiedInstitution);
  const [applications, events, tickets, accounts, decisions, privacy] = await Promise.all([
    db.collection('users').where('organizerInterest', '==', true).limit(100).get(),
    eventSource.limit(100).get(),
    administrator ? db.collection('tickets').limit(100).get() : null,
    administrator ? auth.listUsers(100) : null,
    administrator ? db.collection('governanceAudit').orderBy('recordedAt', 'desc').limit(60).get() : null,
    administrator ? db.collection('privacyRequests').limit(100).get() : null,
  ]);
  const candidates = applications.empty ? { users: [] }
    : await auth.getUsers(applications.docs.map(doc => ({ uid: doc.id })));
  return res.json({
    institution: administrator ? null : actor.verifiedInstitution,
    applicants: candidates.users.filter(user =>
      user.emailVerified && !user.disabled && !['admin', 'institution', 'organizer'].includes(user.customClaims?.role)
        && (administrator || user.customClaims?.verifiedInstitution === actor.verifiedInstitution)
    ).map(user => ({ id: user.uid, name: user.displayName ?? '', email: user.email })),
    events: events.docs.map(doc => ({ id: doc.id, title: doc.get('title'), status: doc.get('status') })),
    tickets: tickets?.docs.map(doc => ({ id: doc.id, subject: doc.get('subject'), description: doc.get('description'), status: doc.get('status') })) ?? [],
    accounts: accounts?.users.map(user => ({
      id: user.uid, email: user.email, role: user.customClaims?.role ?? 'participant',
      disabled: user.disabled, canSuspend: user.uid !== actor.uid && user.customClaims?.role !== 'admin',
    })) ?? [],
    privacyRequests: privacy?.docs.map(doc => ({ id: doc.id, email: doc.get('email'), status: doc.get('status') })) ?? [],
    audit: decisions?.docs.map(doc => ({
      id: doc.id, action: doc.get('action'), targetId: doc.get('targetId'),
      recordedAt: doc.get('recordedAt')?.toDate().toISOString(),
    })) ?? [],
  });
});

router.post('/organizers/:uid/approve', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  if (!/^[\w-]{1,128}$/.test(uid)) return res.sendStatus(400);
  const auth = getAuth(getApp());
  const profile = db.collection('users').doc(uid);
  const [account, applicant] = await Promise.all([
    auth.getUsers([{ uid }]).then(result => result.users[0]),
    profile.get(),
  ]);
  if (!account || !account.emailVerified || account.disabled || applicant.get('organizerInterest') !== true ||
      (actor.role !== 'admin' && account.customClaims?.verifiedInstitution !== actor.verifiedInstitution)) {
    return res.status(404).json({ message: 'Organizer application unavailable.' });
  }
  const claims = account.customClaims ?? {};
  if (claims.role && !['participant', 'organizer'].includes(claims.role)) {
    return res.status(409).json({ message: 'The account has another privileged role.' });
  }
  await auth.setCustomUserClaims(uid, { ...claims, role: 'organizer' });
  await audit(db, actor.uid, { action: 'organizer-approved', targetId: uid });
  return res.sendStatus(204);
});

router.post('/accounts/:uid/suspension', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  if (actor.role !== 'admin' || uid === actor.uid) return res.sendStatus(403);
  if (!/^[\w-]{1,128}$/.test(uid) || typeof req.body?.disabled !== 'boolean') return res.sendStatus(400);
  const auth = getAuth(getApp());
  const { users: [account] } = await auth.getUsers([{ uid }]);
  if (!account) return res.sendStatus(404);
  if (account.customClaims?.role === 'admin') return res.sendStatus(403);
  const disabled = req.body.disabled;
  await auth.updateUser(uid, { disabled });
  if (disabled) await auth.revokeRefreshTokens(uid);
  await audit(db, actor.uid, { action: disabled ? 'account-suspended' : 'account-restored', targetId: uid });
  return res.sendStatus(204);
});

router.post('/events/:id/pause', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!/^[\w-]{1,128}$/.test(id)) return res.sendStatus(400);
  const event = db.collection('events').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists) return 404;
    if (snapshot.get('moderationStatus') === 'Paused') return 204;
    if (!['Active', 'Published'].includes(snapshot.get('status'))) return 409;
    tx.update(event, { status: 'Paused', moderationStatus: 'Paused' });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: 'event-paused', recordedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

router.post('/tickets/:id/close', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!/^[\w-]{1,128}$/.test(id)) return res.sendStatus(400);
  const ticket = db.collection('tickets').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ticket);
    if (!snapshot.exists) return 404;
    if (snapshot.get('status') === 'Closed') return 204;
    tx.update(ticket, { status: 'Closed', closedAt: FieldValue.serverTimestamp() });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: 'ticket-closed', recordedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

module.exports = router;
