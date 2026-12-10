const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { createHash } = require('node:crypto');
const { labels, lifecycleOf, lifecycleFields, publicationIssues } = require('../lib/eventLifecycle');
const { requireWebOrganizer } = require('../middleware/webSession');
const { isEventOrganizer, resolveRoundName } = require('../lib/eventAccess');
const { addNotification } = require('../lib/notifications');

const router = express.Router();
const idPattern = /^[\w-]{1,128}$/;

router.post('/check', requireWebOrganizer, (req, res) => {
  const issues = publicationIssues(req.body ?? {}, Date.now());
  return res.json({ issues });
});

router.post('/:eventId/publish', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists || !isEventOrganizer(snapshot.data(), actor.uid)) return { status: 404 };
    const data = snapshot.data();
    const state = lifecycleOf(data);
    if (data.moderationStatus === 'Paused') return { status: 409 };
    if (data.status === 'Paused' && ['published', 'registration_closed', 'in_progress'].includes(state)) {
      tx.update(event, { ...lifecycleFields(state), updatedAt: FieldValue.serverTimestamp() });
      return { status: 204 };
    }
    if (['pending_approval', 'published'].includes(state)) return { status: 204 };
    if (state !== 'draft') return { status: 409 };
    const issues = publicationIssues(data, Date.now());
    if (issues.length) return { status: 422, issues };
    tx.update(event, {
      ...lifecycleFields('pending_approval'),
      approvalRequestedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { status: 204 };
  });
  if (result.issues) return res.status(result.status).json({ message: result.issues.join(' '), issues: result.issues });
  return res.sendStatus(result.status);
});

const nextLifecycleState = {
  published: 'registration_closed',
  registration_closed: 'in_progress',
  in_progress: 'completed',
  completed: 'archived',
};

router.post('/:eventId/status', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  const input = req.body?.status;
  const nextState = Object.keys(labels).find(state => state === input || labels[state] === input);
  if (!idPattern.test(eventId) || !Object.values(nextLifecycleState).includes(nextState)) {
    return res.status(400).json({ message: 'Invalid event status.' });
  }
  const event = db.collection('events').doc(eventId);
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists || !isEventOrganizer(snapshot.data(), actor.uid)) return 404;
    const data = snapshot.data();
    const state = lifecycleOf(data);
    if (data.moderationStatus === 'Paused' && nextState !== 'archived') return 409;
    if (state === nextState) return 204;
    if (nextLifecycleState[state] !== nextState) return 409;
    tx.update(event, { ...lifecycleFields(nextState), updatedAt: FieldValue.serverTimestamp() });
    return 204;
  });
  return result === 204 ? res.sendStatus(204) : res.status(result).json({ message: 'Status transition not allowed.' });
});

router.post('/:eventId/advance-round', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const eventRef = db.collection('events').doc(eventId);
  const targetIndex = Number.isInteger(req.body?.roundIndex) ? req.body.roundIndex : null;

  const outcome = await db.runTransaction(async tx => {
    const [eventDoc, roundsSnap, regsSnap] = await Promise.all([
      tx.get(eventRef),
      tx.get(eventRef.collection('rounds').orderBy('order', 'asc')),
      tx.get(eventRef.collection('registrations').where('status', '==', 'Approved').limit(200)),
    ]);
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid)) return { status: 404 };
    const data = eventDoc.data();
    const state = lifecycleOf(data);
    if (data.status === 'Paused' || !['registration_closed', 'in_progress'].includes(state)) return { status: 409, message: 'Close registration before advancing rounds.' };
    const rounds = !roundsSnap.empty ? roundsSnap.docs.map(d => d.data()) : (Array.isArray(data.rounds) ? data.rounds : []);
    if (!rounds.length) return { status: 409, message: 'No rounds configured for this event.' };
    const nextIdx = targetIndex !== null ? targetIndex : (data.currentRoundIndex ?? 0) + 1;
    if (nextIdx < 0 || nextIdx >= rounds.length) return { status: 409, message: 'Final round already reached.' };
    const roundName = resolveRoundName(rounds[nextIdx]) || `Round ${nextIdx + 1}`;
    tx.update(eventRef, {
      currentRoundIndex: nextIdx,
      ...lifecycleFields('in_progress'),
      updatedAt: FieldValue.serverTimestamp(),
    });
    regsSnap.docs.forEach(reg => {
      addNotification(tx, db, reg.id, {
        title: `Round opened: ${roundName}`,
        message: `${data.title || 'Your event'} has moved to ${roundName}. Check your competition workspace for next steps.`,
        eventId,
        type: 'round-opened',
      });
    });
    return { status: 200, currentRoundIndex: nextIdx, roundName };
  });

  if (outcome.status !== 200) return res.status(outcome.status).json({ message: outcome.message || 'Unable to advance round.' });
  return res.json(outcome);
});

router.post('/:eventId/co-organizers', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  const action = req.body?.action === 'remove' ? 'remove' : 'add';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
  if (!idPattern.test(eventId)) return res.sendStatus(400);

  const eventRef = db.collection('events').doc(eventId);
  const eventDoc = await eventRef.get();
  if (!eventDoc.exists || eventDoc.get('organizerId') !== actor.uid) {
    return res.status(404).json({ message: 'Only the primary organizer can manage co-organizers.' });
  }

  if (action === 'remove') {
    if (!idPattern.test(targetUid)) return res.status(400).json({ message: 'Invalid co-organizer ID.' });
    const existingProfiles = Array.isArray(eventDoc.get('coOrganizerProfiles')) ? eventDoc.get('coOrganizerProfiles') : [];
    await eventRef.update({
      coOrganizerIds: FieldValue.arrayRemove(targetUid),
      coOrganizerProfiles: existingProfiles.filter(item => item.uid !== targetUid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return res.sendStatus(204);
  }

  if (!email || !email.includes('@')) return res.status(400).json({ message: 'Enter a valid organizer email address.' });
  let invited;
  try {
    invited = await getAuth(getApps()[0]).getUserByEmail(email);
  } catch {
    return res.status(404).json({ message: 'No ORIN account found for that email.' });
  }
  if (invited.uid === actor.uid || !invited.emailVerified || invited.disabled) {
    return res.status(409).json({ message: 'Choose another active, verified organizer.' });
  }
  if (invited.customClaims?.role !== 'organizer') {
    return res.status(409).json({ message: 'The invited user must already be an approved organizer.' });
  }
  const scope = eventDoc.get('institutionScope');
  if (scope && invited.customClaims?.verifiedInstitution && invited.customClaims.verifiedInstitution !== scope) {
    return res.status(409).json({ message: 'Co-organizers must belong to the same institution.' });
  }

  const profileSnap = await db.collection('users').doc(invited.uid).get();
  const profileEntry = {
    uid: invited.uid,
    email: invited.email,
    name: profileSnap.get('displayName') || invited.displayName || invited.email,
  };
  const existingProfiles = Array.isArray(eventDoc.get('coOrganizerProfiles')) ? eventDoc.get('coOrganizerProfiles') : [];
  const updatedProfiles = [...existingProfiles.filter(item => item.uid !== invited.uid), profileEntry];

  await eventRef.update({
    coOrganizerIds: FieldValue.arrayUnion(invited.uid),
    coOrganizerProfiles: updatedProfiles,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return res.json({ coOrganizer: profileEntry });
});

router.post('/:eventId/view', async (req, res) => {
  const { eventId } = req.params;
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.sendStatus(401);
  const app = getApps()[0] ?? initializeApp();
  let actor;
  try {
    actor = await getAuth(app).verifyIdToken(bearer[1], true);
  } catch {
    return res.sendStatus(401);
  }
  const sessionId = req.body?.sessionId ?? String(actor.auth_time);
  if (typeof sessionId !== 'string' || !idPattern.test(sessionId)) return res.sendStatus(400);
  const db = getFirestore(app);
  const event = db.collection('events').doc(eventId);
  const key = createHash('sha256').update(JSON.stringify([actor.uid, sessionId])).digest('hex');
  const view = event.collection('viewSessions').doc(key);
  const code = await db.runTransaction(async tx => {
    const [snapshot, priorView] = await Promise.all([tx.get(event), tx.get(view)]);
    if (!snapshot.exists || !['Active', 'Published', 'Registration Closed', 'In Progress', 'Completed'].includes(snapshot.get('status'))) return 404;
    if (priorView.exists) return 204;
    const data = snapshot.data();
    const viewCount = Math.max(data.viewCount ?? 0, data.viewsCount ?? 0) + 1;
    tx.create(view, { createdAt: FieldValue.serverTimestamp() });
    tx.update(event, { viewCount, viewsCount: viewCount });
    return 204;
  });
  return res.sendStatus(code);
});

module.exports = router;
