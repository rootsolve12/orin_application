const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

const router = express.Router();
const fields = [
  'firstName', 'lastName', 'email', 'mobile', 'gender', 'institute',
  'userType', 'domain', 'course', 'specialization', 'gradYear', 'duration',
];

function deadlineMillis(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value !== 'string') return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const start = Date.parse(value);
    return Number.isFinite(start) && new Date(start).toISOString().slice(0, 10) === value
      ? start + 86_400_000 : NaN;
  }
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
}

router.post('/:eventId', async (req, res) => {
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

  const db = getFirestore(firebase);
  const event = db.collection('events').doc(eventId);
  const profile = db.collection('users').doc(actor.uid);
  const registration = event.collection('registrations').doc(actor.uid);
  const outcome = await db.runTransaction(async tx => {
    const [eventDoc, profileDoc, existing] = await tx.getAll(event, profile, registration);
    if (!eventDoc.exists || !profileDoc.exists) return [404, 'Event or profile unavailable.'];
    if (existing.exists) return [200, existing.get('status')];
    const data = eventDoc.data();
    const deadline = deadlineMillis(data.registrationDeadline);
    if (!['Active', 'Published'].includes(data.status) || !Number.isFinite(deadline) || deadline <= Date.now()) {
      return [409, 'Registration is closed.'];
    }
    const capacity = Number(data.maxCapacity ?? 0);
    const count = data.registeredCount ?? 0;
    if (!Number.isSafeInteger(capacity) || capacity < 0 || !Number.isSafeInteger(count) || count < 0) {
      return [409, 'Event capacity is unavailable.'];
    }
    if (capacity > 0 && count >= capacity) return [409, 'Event is full.'];
    const college = typeof data.hostingCollege === 'string' ? data.hostingCollege.trim().toLowerCase() : '';
    const institution = profileDoc.get('institution');
    if (data.eligibility === 'In-Campus (Restricted to Hosting College)' &&
      (!college || typeof institution !== 'string' || institution.trim().toLowerCase() !== college)) {
      return [403, 'Campus eligibility not met.'];
    }
    tx.create(registration, {
      eventId, userId: actor.uid, status: 'Pending',
      formData: { registrationData }, registeredAt: FieldValue.serverTimestamp(),
    });
    tx.update(event, { registeredCount: count + 1 });
    tx.update(profile, { registeredEvents: FieldValue.arrayUnion(eventId) });
    return [201, 'Pending'];
  });
  const [status, value] = outcome;
  return res.status(status).json(status < 300 ? { status: value } : { message: value });
});

module.exports = router;
