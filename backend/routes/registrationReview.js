const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const { requireWebOrganizer } = require('../middleware/webSession');

const { changeSeat } = require('../lib/registrationCapacity');
const { addNotification } = require('../lib/notifications');
const { isEventOrganizer } = require('../lib/eventAccess');
const router = express.Router();
const transitions = {
  Pending: ['Approved', 'Rejected', 'Waitlisted'],
  Waitlisted: ['Approved', 'Rejected'],
};

async function applyDecision(db, actor, eventId, userId, { status, checkIn, note }) {
  const event = db.collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(userId);
  return db.runTransaction(async tx => {
    const [eventDoc, registrationDoc] = await tx.getAll(event, registration);
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid)) return 404;
    if (!registrationDoc.exists) return 404;
    const previousStatus = registrationDoc.get('status');
    if (checkIn) {
      if (previousStatus !== 'Approved') return 409;
      if (!registrationDoc.get('checkedIn')) {
        const checkedInAt = FieldValue.serverTimestamp();
        tx.update(registration, { checkedIn: true, checkedInAt, updatedAt: checkedInAt });
        tx.create(registration.collection('decisions').doc(), {
          actorId: actor.uid, action: 'check-in', decidedAt: checkedInAt,
        });
      }
      return 204;
    }
    if (previousStatus === status) return 204;
    if (!Object.hasOwn(transitions, previousStatus) || !transitions[previousStatus].includes(status)) return 409;
    if (!await changeSeat(tx, event, eventDoc.data(), registrationDoc, status)) return 409;
    const updatedAt = FieldValue.serverTimestamp();
    const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null;
    tx.update(registration, {
      status,
      updatedAt,
      seatReserved: status === 'Approved',
      ...(status === 'Waitlisted' ? { waitlistedAt: updatedAt } : {}),
      ...(cleanNote ? { organizerNote: cleanNote } : {}),
    });
    tx.create(registration.collection('decisions').doc(), {
      actorId: actor.uid,
      previousStatus,
      status,
      ...(cleanNote ? { note: cleanNote } : {}),
      decidedAt: updatedAt,
    });
    const eventTitle = eventDoc.get('title') || 'your event';
    addNotification(tx, db, userId, {
      title: `Registration ${status.toLowerCase()}`,
      message: `Your registration for ${eventTitle} is now ${status.toLowerCase()}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
      eventId,
      type: `registration-${status.toLowerCase()}`,
    });
    return 204;
  });
}

router.post('/:eventId/bulk', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  const { userIds, status, note } = req.body ?? {};
  if (!/^[\w-]{1,128}$/.test(eventId) || !Array.isArray(userIds) || userIds.length === 0 || userIds.length > 50 ||
      !['Approved', 'Rejected', 'Waitlisted'].includes(status) ||
      userIds.some(id => typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id))) {
    return res.status(400).json({ message: 'Select up to 50 valid participants and a valid decision.' });
  }
  const uniqueIds = [...new Set(userIds)];
  let updated = 0;
  let skipped = 0;
  for (const userId of uniqueIds) {
    const code = await applyDecision(db, actor, eventId, userId, { status, checkIn: false, note });
    if (code === 204) updated += 1;
    else if (code === 404 && updated === 0) {
      const eventDoc = await db.collection('events').doc(eventId).get();
      if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid)) {
        return res.status(404).json({ message: 'Event unavailable.' });
      }
      skipped += 1;
    } else {
      skipped += 1;
    }
  }
  return res.json({ updated, skipped });
});

router.post('/:eventId/:userId', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId, userId } = req.params;
  const status = req.body?.status;
  const checkIn = req.body?.action === 'check-in';
  const note = req.body?.note;
  if (![eventId, userId].every(id => /^[\w-]{1,128}$/.test(id)) ||
      (!checkIn && !['Approved', 'Rejected', 'Waitlisted'].includes(status))) {
    return res.status(400).json({ message: 'Invalid registration decision.' });
  }

  const result = await applyDecision(db, actor, eventId, userId, { status, checkIn, note });
  if (result === 404) return res.status(404).json({ message: 'Registration unavailable.' });
  if (result === 409) return res.status(409).json({ message: 'This registration cannot be changed from its current status.' });
  return res.sendStatus(204);
});

module.exports = router;
