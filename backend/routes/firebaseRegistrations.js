const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

const { changeSeat, registrationOpen } = require('../lib/registrationCapacity');
const router = express.Router();
const fields = [
  'firstName', 'lastName', 'email', 'mobile', 'gender', 'institute',
  'userType', 'domain', 'course', 'specialization', 'gradYear', 'duration',
];


router.use('/:eventId', async (req, res, next) => {
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.status(401).json({ message: 'Sign in to register.' });

  const firebase = getApps()[0] ?? initializeApp();
  let actor;
  try {
    actor = await getAuth(firebase).verifyIdToken(bearer[1], true);
  } catch {
    return res.status(401).json({ message: 'Sign in to register.' });
  }
  if (actor.email_verified !== true || typeof actor.email !== 'string') {
    return res.status(403).json({ message: 'Verify your email address before registering.' });
  }

  req.registrationSession = { actor, db: getFirestore(firebase) };
  return next();
});

router.post('/:eventId', async (req, res) => {
  const { actor, db } = req.registrationSession;
  const { eventId } = req.params;
  const details = req.body?.registrationData;
  if (!/^[\w-]{1,128}$/.test(eventId) || !details || Array.isArray(details) ||
    typeof details !== 'object' || req.body.consent !== true ||
    Object.entries(details).some(([key, value]) => !fields.includes(key) || typeof value !== 'string' || value.length > 256) ||
    !['firstName', 'institute', 'mobile'].every(key => details[key]?.trim())) {
    return res.status(400).json({ message: 'Complete the required registration fields and confirm consent.' });
  }
  const registrationData = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value.trim()]));
  registrationData.email = actor.email;

  const event = db.collection('events').doc(eventId);
  const profile = db.collection('users').doc(actor.uid);
  const registration = event.collection('registrations').doc(actor.uid);
  const outcome = await db.runTransaction(async tx => {
    const [eventDoc, profileDoc, existing] = await tx.getAll(event, profile, registration);
    if (!eventDoc.exists || !profileDoc.exists) return [404, 'Event or profile unavailable.'];
    if (existing.exists) return [200, existing.get('status')];
    const data = eventDoc.data();
    if (!registrationOpen(data)) {
      return [409, 'Registration is closed.'];
    }
    const capacity = Number(data.maxCapacity ?? 0);
    const count = data.registeredCount ?? 0;
    if (!Number.isSafeInteger(capacity) || capacity < 0 || !Number.isSafeInteger(count) || count < 0) {
      return [409, 'Event capacity is unavailable.'];
    }
    const college = typeof data.hostingCollege === 'string' ? data.hostingCollege.trim().toLowerCase() : '';
    const institution = actor.verifiedInstitution;
    if (data.eligibility === 'In-Campus (Restricted to Hosting College)' &&
      (!college || typeof institution !== 'string' || institution.trim().toLowerCase() !== college)) {
      return [403, 'Campus eligibility not met.'];
    }
    const seatReserved = capacity === 0 || count < capacity;
    if (!seatReserved && data.waitlistEnabled !== true) return [409, 'Event is full.'];
    const status = seatReserved ? 'Pending' : 'Waitlisted';
    const registeredAt = FieldValue.serverTimestamp();
    tx.create(registration, {
      eventId, userId: actor.uid, status, seatReserved, registeredAt,
      ...(seatReserved ? {} : { waitlistedAt: registeredAt }),
      formData: { registrationData },
    });
    const now = Date.now();
    const minimumDay = new Date(now - 6 * 86_400_000).toISOString().slice(0, 10);
    const day = new Date(now).toISOString().slice(0, 10);
    const registrationActivity = Object.fromEntries(Object.entries(data.registrationActivity ?? {})
      .filter(([date, total]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= minimumDay && date <= day && Number.isSafeInteger(total)));
    registrationActivity[day] = (registrationActivity[day] ?? 0) + 1;
    tx.update(event, { registrationActivity, ...(seatReserved && { registeredCount: count + 1 }) });
    tx.update(profile, { registeredEvents: FieldValue.arrayUnion(eventId) });
    return [201, status];
  });
  const [status, value] = outcome;
  return res.status(status).json(status < 300 ? { status: value } : { message: value });
});

router.post('/:eventId/cancel', async (req, res) => {
  const { actor, db } = req.registrationSession;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(actor.uid);
  const result = await db.runTransaction(async tx => {
    const [snapshot, entry] = await tx.getAll(event, registration);
    if (!snapshot.exists || !entry.exists) return 404;
    const previousStatus = entry.get('status');
    if (previousStatus === 'Cancelled') return 204;
    if (!registrationOpen(snapshot.data()) || entry.get('checkedIn') ||
        !['Pending', 'Approved', 'Waitlisted'].includes(previousStatus)) return 409;
    if (!await changeSeat(tx, event, snapshot.data(), entry, 'Cancelled')) return 409;
    const updatedAt = FieldValue.serverTimestamp();
    tx.update(registration, { status: 'Cancelled', seatReserved: false, updatedAt });
    tx.create(registration.collection('decisions').doc(), {
      actorId: actor.uid, previousStatus, status: 'Cancelled', decidedAt: updatedAt,
    });
    return 204;
  });
  if (result === 409) return res.status(409).json({ message: 'This registration can no longer be cancelled.' });
  return res.sendStatus(result);
});

module.exports = router;
