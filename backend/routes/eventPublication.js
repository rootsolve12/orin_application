const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('../lib/deadline');
const { requireWebOrganizer } = require('../middleware/webSession');
const { isEventOrganizer, resolveRoundName } = require('../lib/eventAccess');
const { addNotification } = require('../lib/notifications');

const router = express.Router();
const idPattern = /^[\w-]{1,128}$/;

function publicationIssues(event, now) {
  const issues = [];
  if (typeof event.title !== 'string' || !event.title.trim()) issues.push('Enter an event title.');
  if (typeof event.description !== 'string' || !event.description.trim()) issues.push('Describe the event.');
  const start = deadlineMillis(event.date);
  const end = deadlineMillis(event.endDate || event.date);
  const registrationDeadline = deadlineMillis(event.registrationDeadline);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end <= now) {
    issues.push('Enter a valid schedule that ends in the future.');
  }
  if (!Number.isFinite(registrationDeadline) || registrationDeadline <= now || registrationDeadline > start) {
    issues.push('Set a future registration deadline on or before the event start date.');
  }
  const capacity = Number(event.maxCapacity ?? 0);
  if (!Number.isSafeInteger(capacity) || capacity < 0 || capacity < (event.registeredCount ?? 0) && capacity !== 0) {
    issues.push('Capacity must be a whole number that accommodates existing registrations.');
  }
  if (!['Online', 'Offline', 'Hybrid'].includes(event.mode)) issues.push('Choose an event format.');
  if (['Offline', 'Hybrid'].includes(event.mode) && (typeof event.location !== 'string' || !event.location.trim())) {
    issues.push('Add the city or venue for in-person attendance.');
  }
  if (event.isTeamEvent) {
    const minimum = Number(event.minTeamSize);
    const maximum = Number(event.maxTeamSize);
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 1 || maximum < minimum || maximum > 20) {
      issues.push('Team sizes must be between 1 and 20, with the minimum below or equal to the maximum.');
    }
  }
  return issues;
}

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
    if (data.status === 'Published') return { status: 204 };
    if (!['Draft', 'Paused', 'Registration Closed'].includes(data.status) || data.moderationStatus === 'Paused') return { status: 409 };
    const issues = publicationIssues(data, Date.now());
    if (issues.length) return { status: 422, issues };
    tx.update(event, { status: 'Published', publishedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    return { status: 204 };
  });
  if (result.issues) return res.status(result.status).json({ message: result.issues.join(' '), issues: result.issues });
  return res.sendStatus(result.status);
});

const ALLOWED_STATUS_TRANSITIONS = {
  Draft: ['Published', 'Archived'],
  Published: ['Registration Closed', 'In Progress', 'Paused', 'Completed', 'Archived'],
  Active: ['Registration Closed', 'In Progress', 'Paused', 'Completed', 'Archived'],
  'Registration Closed': ['Published', 'In Progress', 'Paused', 'Completed', 'Archived'],
  'In Progress': ['Completed', 'Paused', 'Archived'],
  Paused: ['Published', 'In Progress', 'Archived'],
  Completed: ['Archived'],
  Archived: ['Draft'],
};

router.post('/:eventId/status', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  const nextStatus = req.body?.status;
  if (!idPattern.test(eventId) || !Object.hasOwn(ALLOWED_STATUS_TRANSITIONS, nextStatus)) {
    return res.status(400).json({ message: 'Invalid event status.' });
  }
  const event = db.collection('events').doc(eventId);
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists || !isEventOrganizer(snapshot.data(), actor.uid)) return 404;
    const data = snapshot.data();
    if (data.moderationStatus === 'Paused' && nextStatus !== 'Archived') return 409;
    if (data.status === nextStatus) return 204;
    const allowed = ALLOWED_STATUS_TRANSITIONS[data.status] ?? [];
    if (!allowed.includes(nextStatus)) return 409;
    if (nextStatus === 'Published') {
      const issues = publicationIssues(data, Date.now());
      if (issues.length) return { status: 422, issues };
    }
    tx.update(event, { status: nextStatus, updatedAt: FieldValue.serverTimestamp() });
    return 204;
  });
  if (typeof result === 'object' && result.issues) {
    return res.status(result.status).json({ message: result.issues.join(' '), issues: result.issues });
  }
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
    const rounds = !roundsSnap.empty ? roundsSnap.docs.map(d => d.data()) : (Array.isArray(data.rounds) ? data.rounds : []);
    if (!rounds.length) return { status: 409, message: 'No rounds configured for this event.' };
    const nextIdx = targetIndex !== null ? targetIndex : (data.currentRoundIndex ?? 0) + 1;
    if (nextIdx < 0 || nextIdx >= rounds.length) return { status: 409, message: 'Final round already reached.' };
    const roundName = resolveRoundName(rounds[nextIdx]) || `Round ${nextIdx + 1}`;
    tx.update(eventRef, {
      currentRoundIndex: nextIdx,
      status: ['Published', 'Active', 'Registration Closed'].includes(data.status) ? 'In Progress' : data.status,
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
  try {
    await getAuth(app).verifyIdToken(bearer[1], true);
  } catch {
    return res.sendStatus(401);
  }
  const eventRef = getFirestore(app).collection('events').doc(eventId);
  await eventRef.update({ viewsCount: FieldValue.increment(1) }).catch(() => null);
  return res.sendStatus(204);
});

module.exports = router;
