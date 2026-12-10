const express = require('express');
const { randomBytes } = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

const router = express.Router();
const validId = /^[\w-]{1,128}$/;
const maxMembers = 20;

router.use(async (req, res, next) => {
  const authorization = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!authorization) return res.status(401).json({ message: 'Sign in to manage teams.' });
  const app = getApps()[0] ?? initializeApp();
  try {
    const user = await getAuth(app).verifyIdToken(authorization[1], true);
    if (user.email_verified !== true) return res.status(403).json({ message: 'Verify your email before joining a team.' });
    req.teamSession = { db: getFirestore(app), uid: user.uid };
  } catch {
    return res.status(401).json({ message: 'Sign in to manage teams.' });
  }
  return next();
});

router.post('/create', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const eventId = req.body?.eventId ?? null;
  if (name.length < 2 || name.length > 100 || (eventId !== null && (typeof eventId !== 'string' || !validId.test(eventId)))) {
    return res.status(400).json({ message: 'Enter a valid team name and event.' });
  }
  const { db, uid } = req.teamSession;
  const profile = db.collection('users').doc(uid);
  const team = db.collection('teams').doc();
  const inviteCode = randomBytes(12).toString('hex').toUpperCase();
  const invitations = db.collection('teamInvitations');
  const result = await db.runTransaction(async tx => {
    const current = await tx.get(profile);
    if (!current.exists) return 404;
    if (current.get('teamId')) return 409;
    if (eventId) {
      const event = db.collection('events').doc(eventId);
      const [eventDoc, registration] = await tx.getAll(event, event.collection('registrations').doc(uid));
      if (!eventDoc.get('isTeamEvent') || registration.get('status') !== 'Approved') return 403;
    }
    tx.create(team, {
      name, leaderId: uid, eventId, memberIds: [uid], inviteCode,
      tasks: [], links: [], vault: [], createdAt: FieldValue.serverTimestamp(),
    });
    tx.create(invitations.doc(inviteCode), { teamId: team.id, createdAt: FieldValue.serverTimestamp() });
    tx.update(profile, { teamId: team.id });
    return 201;
  });
  if (result === 404) return res.status(result).json({ message: 'Complete your profile first.' });
  if (result === 409) return res.status(result).json({ message: 'Leave your current team before creating another.' });
  if (result === 403) return res.status(result).json({ message: 'An approved team-event registration is required.' });
  return res.status(result).json({ id: team.id, inviteCode });
});

router.post('/join', async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!/^(?:[A-Z0-9]{6}|[A-F0-9]{24})$/.test(code)) return res.status(400).json({ message: 'Enter a valid team invite code.' });
  const { db, uid } = req.teamSession;
  const profile = db.collection('users').doc(uid);
  const result = await db.runTransaction(async tx => {
    const current = await tx.get(profile);
    if (!current.exists) return { status: 404, message: 'Complete your profile first.' };
    const invitation = await tx.get(db.collection('teamInvitations').doc(code));
    let teamId = invitation.get('teamId');
    if (!teamId && code.length === 6) {
      const legacy = await tx.get(db.collection('teams').where('inviteCode', '==', code).limit(2));
      if (legacy.size === 1) teamId = legacy.docs[0].id;
    }
    if (!teamId) return { status: 404, message: 'Invite code unavailable.' };
    const team = db.collection('teams').doc(teamId);
    const teamDoc = await tx.get(team);
    const memberIds = teamDoc.get('memberIds');
    if (!Array.isArray(memberIds) || teamDoc.get('disbandedAt') || teamDoc.get('inviteCode') !== code) {
      return { status: 404, message: 'Invite code unavailable.' };
    }
    const currentTeam = current.get('teamId');
    if (currentTeam && currentTeam !== teamId) return { status: 409, message: 'Leave your current team before joining another.' };
    if (!memberIds.includes(uid)) {
      const eventId = teamDoc.get('eventId');
      let limit = maxMembers;
      if (eventId) {
        const event = db.collection('events').doc(eventId);
        const [eventDoc, registration] = await tx.getAll(event, event.collection('registrations').doc(uid));
        if (!eventDoc.get('isTeamEvent') || registration.get('status') !== 'Approved') {
          return { status: 403, message: 'An approved team-event registration is required.' };
        }
        const capacity = Number(eventDoc.get('maxTeamSize'));
        if (Number.isSafeInteger(capacity) && capacity > 0) limit = Math.min(limit, capacity);
      }
      if (memberIds.length >= limit) return { status: 409, message: 'This team is full.' };
      tx.update(team, { memberIds: FieldValue.arrayUnion(uid) });
    }
    if (currentTeam !== teamId) tx.update(profile, { teamId });
    return { status: 200, id: teamId };
  });
  const { status, ...body } = result;
  return res.status(status).json(body);
});

router.post('/:teamId/leave', async (req, res) => {
  const { teamId } = req.params;
  if (!validId.test(teamId)) return res.sendStatus(400);
  const { db, uid } = req.teamSession;
  const team = db.collection('teams').doc(teamId);
  const profile = db.collection('users').doc(uid);
  const status = await db.runTransaction(async tx => {
    const [teamDoc, user] = await tx.getAll(team, profile);
    if (!teamDoc.get('memberIds')?.includes(uid)) return 204;
    if (teamDoc.get('leaderId') === uid) return 409;
    tx.update(team, { memberIds: FieldValue.arrayRemove(uid) });
    if (user.get('teamId') === teamId) tx.update(profile, { teamId: null });
    return 204;
  });
  if (status === 409) return res.status(status).json({ message: 'The team leader must disband the team.' });
  return res.sendStatus(status);
});

router.post('/:teamId/disband', async (req, res) => {
  const { teamId } = req.params;
  if (!validId.test(teamId)) return res.sendStatus(400);
  const { db, uid } = req.teamSession;
  const team = db.collection('teams').doc(teamId);
  const status = await db.runTransaction(async tx => {
    const teamDoc = await tx.get(team);
    if (teamDoc.get('leaderId') !== uid) return 404;
    if (teamDoc.get('disbandedAt')) return 204;
    const roster = [...new Set(teamDoc.get('memberIds') || [])];
    if (roster.length > 400) return 409;
    const profiles = roster.length ? await tx.getAll(...roster.map(id => db.collection('users').doc(id))) : [];
    for (const profile of profiles) {
      if (profile.get('teamId') === teamId) tx.update(profile.ref, { teamId: null });
    }
    tx.update(team, { memberIds: [], disbandedAt: FieldValue.serverTimestamp() });
    const code = teamDoc.get('inviteCode');
    if (typeof code === 'string' && /^[A-F0-9]{24}$/.test(code)) {
      tx.delete(db.collection('teamInvitations').doc(code));
    }
    return 204;
  });
  if (status === 409) return res.status(status).json({ message: 'This legacy team requires operator review.' });
  return res.sendStatus(status);
});

module.exports = router;
