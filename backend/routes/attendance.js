const express = require('express');
const { createHash, randomBytes } = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const QRCode = require('qrcode');
const { isEventOrganizer } = require('../lib/eventAccess');

const router = express.Router();
const hash = token => createHash('sha256').update(token).digest('hex');

router.use('/:eventId', async (req, res, next) => {
  if (!/^[\w-]{1,128}$/.test(req.params.eventId)) return res.sendStatus(400);
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.sendStatus(401);
  const app = getApps()[0] ?? initializeApp();
  let actor;
  try { actor = await getAuth(app).verifyIdToken(bearer[1], true); }
  catch { return res.sendStatus(401); }
  if (actor.email_verified !== true) return res.sendStatus(403);
  req.attendance = { actor, db: getFirestore(app) };
  return next();
});

router.post('/:eventId/pass', async (req, res) => {
  const { actor, db } = req.attendance;
  const eventId = req.params.eventId;
  const event = db.collection('events').doc(eventId);
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Timestamp.fromMillis(Date.now() + 10 * 60 * 1000);
  const pass = db.collection('attendancePasses').doc(hash(token));
  const registration = event.collection('registrations').doc(actor.uid);
  const allowed = await db.runTransaction(async tx => {
    const [eventDoc, entry] = await tx.getAll(event, registration);
    if (!['Published', 'Active', 'In Progress'].includes(eventDoc.get('status')) || entry.get('status') !== 'Approved' ||
        entry.get('checkedIn') === true) return false;
    const previous = entry.get('activePassHash');
    if (typeof previous === 'string' && /^[a-f0-9]{64}$/.test(previous)) {
      tx.delete(db.collection('attendancePasses').doc(previous));
    }
    tx.create(pass, { eventId, participantId: actor.uid, expiresAt });
    tx.update(registration, { activePassHash: pass.id });
    return true;
  });
  if (!allowed) return res.status(409).json({ message: 'An active event and an approved, unused registration are required.' });
  const code = `orin-pass:${token}`;
  const qr = await QRCode.toDataURL(code, { width: 240, margin: 2 });
  return res.json({ code, qr, expiresAt: expiresAt.toDate().toISOString() });
});

router.post('/:eventId/check-in', async (req, res) => {
  const { actor, db } = req.attendance;
  if (actor.role !== 'organizer') return res.sendStatus(403);
  const code = typeof req.body?.code === 'string' && req.body.code.match(/^orin-pass:([\w-]{43})$/);
  if (!code) return res.status(400).json({ message: 'Scan a valid ORIN attendance pass.' });
  const eventId = req.params.eventId;
  const event = db.collection('events').doc(eventId);
  const pass = db.collection('attendancePasses').doc(hash(code[1]));
  const includeDetails = req.body?.includeDetails === true;
  const result = await db.runTransaction(async tx => {
    const [eventDoc, passDoc] = await tx.getAll(event, pass);
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid) || passDoc.get('eventId') !== eventId) return { code: 404 };
    if (!['Published', 'Active', 'In Progress'].includes(eventDoc.get('status')) ||
        passDoc.get('expiresAt')?.toMillis() <= Date.now()) return { code: 409 };
    const participantId = passDoc.get('participantId');
    const registration = event.collection('registrations').doc(participantId);
    const entry = await tx.get(registration);
    if (entry.get('status') !== 'Approved') return { code: 409 };
    const alreadyCheckedIn = entry.get('checkedIn') === true;
    if (!alreadyCheckedIn) {
      if (entry.get('activePassHash') !== pass.id) return { code: 409 };
      const checkedInAt = FieldValue.serverTimestamp();
      tx.update(registration, { checkedIn: true, checkedInAt, activePassHash: FieldValue.delete() });
      tx.create(registration.collection('decisions').doc(), {
        actorId: actor.uid, action: 'qr-check-in', decidedAt: checkedInAt,
      });
    }
    const details = entry.get('formData')?.registrationData ?? {};
    const participantName = [details.firstName, details.lastName].filter(Boolean).join(' ').trim() || participantId;
    return {
      code: includeDetails ? 200 : 204,
      details: {
        participantId,
        participantName,
        institute: details.institute || '',
        alreadyCheckedIn,
        status: 'Approved',
      },
    };
  });
  if (result.code === 404) return res.status(404).json({ message: 'This pass is unavailable for the selected event.' });
  if (result.code === 409) return res.status(409).json({ message: 'This pass has expired or cannot be checked in.' });
  if (result.code === 200) return res.status(200).json(result.details);
  return res.sendStatus(result.code);
});

module.exports = router;
