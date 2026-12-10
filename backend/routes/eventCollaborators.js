const express = require('express');
const { getApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue } = require('firebase-admin/firestore');
const { requireWebOrganizer } = require('../middleware/webSession');

const router = express.Router();
const isId = value => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const inviteRef = (db, eventId, uid) => db.collection('eventInvitations').doc(`${eventId}~${uid}`);

router.use(requireWebOrganizer);

router.post('/inbox', async (req, res) => {
  const { db, actor } = req.orin;
  const snapshot = await db.collection('eventInvitations').where('uid', '==', actor.uid)
    .where('status', '==', 'Pending').limit(50).get();
  return res.json({ invitations: snapshot.docs.filter(doc => doc.get('institution') === actor.verifiedInstitution)
    .map(doc => ({ eventId: doc.get('eventId'), title: doc.get('title') })) });
});

router.post('/:eventId/members', async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  if (!isId(eventId)) return res.sendStatus(400);
  const event = await db.collection('events').doc(eventId).get();
  if (event.get('organizerId') !== actor.uid) return res.sendStatus(404);
  const invitations = await db.collection('eventInvitations').where('eventId', '==', eventId).limit(100).get();
  return res.json({ members: invitations.docs.filter(doc => ['Pending', 'Accepted'].includes(doc.get('status')))
    .map(doc => ({ uid: doc.get('uid'), email: doc.get('email'), status: doc.get('status') })) });
});

router.post('/:eventId/invite', async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!isId(eventId) || email.length > 254 || !email.includes('@')) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  if ((await event.get()).get('organizerId') !== actor.uid) return res.sendStatus(404);
  let recipient;
  try { recipient = await getAuth(getApp()).getUserByEmail(email); }
  catch (error) {
    if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-email') return res.sendStatus(404);
    throw error;
  }
  if (recipient.uid === actor.uid || recipient.disabled || !recipient.emailVerified || recipient.customClaims?.role !== 'organizer' ||
      !actor.verifiedInstitution || recipient.customClaims.verifiedInstitution !== actor.verifiedInstitution) {
    return res.status(403).json({ message: 'Invite a verified organizer from your college.' });
  }
  const invite = inviteRef(db, eventId, recipient.uid);
  const code = await db.runTransaction(async tx => {
    const [snapshot, existing] = await tx.getAll(event, invite);
    if (snapshot.get('organizerId') !== actor.uid || snapshot.get('institutionScope') !== actor.verifiedInstitution) return 403;
    if (['Pending', 'Accepted'].includes(existing.get('status'))) return 204;
    const active = await tx.get(db.collection('eventInvitations').where('eventId', '==', eventId)
      .where('status', 'in', ['Pending', 'Accepted']).limit(12));
    if (active.size >= 12) return 409;
    tx.set(invite, { uid: recipient.uid, email: recipient.email ?? email, eventId, title: snapshot.get('title') ?? '',
      institution: actor.verifiedInstitution, status: 'Pending', updatedAt: FieldValue.serverTimestamp() });
    return 204;
  });
  return res.sendStatus(code);
});

router.post('/:eventId/respond', async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  const { accept } = req.body ?? {};
  if (!isId(eventId) || typeof accept !== 'boolean') return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const invite = inviteRef(db, eventId, actor.uid);
  const code = await db.runTransaction(async tx => {
    const [snapshot, invitation] = await tx.getAll(event, invite);
    if (!actor.verifiedInstitution || snapshot.get('institutionScope') !== actor.verifiedInstitution ||
        invitation.get('institution') !== actor.verifiedInstitution) return 404;
    const status = accept ? 'Accepted' : 'Declined';
    if (invitation.get('status') === status) return 204;
    if (invitation.get('status') !== 'Pending') return 409;
    tx.update(invite, { status, updatedAt: FieldValue.serverTimestamp() });
    if (accept) tx.update(event, { collaboratorIds: FieldValue.arrayUnion(actor.uid) });
    return 204;
  });
  return res.sendStatus(code);
});

router.post('/:eventId/revoke', async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  const { uid } = req.body ?? {};
  if (!isId(eventId) || !isId(uid)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const invite = inviteRef(db, eventId, uid);
  const code = await db.runTransaction(async tx => {
    const [snapshot, invitation] = await tx.getAll(event, invite);
    if (snapshot.get('organizerId') !== actor.uid || !invitation.exists) return 404;
    if (invitation.get('status') === 'Revoked') return 204;
    tx.update(event, { collaboratorIds: FieldValue.arrayRemove(uid) });
    tx.update(invite, { status: 'Revoked', updatedAt: FieldValue.serverTimestamp() });
    return 204;
  });
  return res.sendStatus(code);
});

module.exports = router;
