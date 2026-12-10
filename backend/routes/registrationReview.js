const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const { requireWebOrganizer } = require('../middleware/webSession');

const { changeSeat } = require('../lib/registrationCapacity');
const router = express.Router();
const transitions = {
  Pending: ['Approved', 'Rejected', 'Waitlisted'],
  Waitlisted: ['Approved', 'Rejected'],
};

router.post('/:eventId/:userId', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId, userId } = req.params;
  const status = req.body?.status;
  const checkIn = req.body?.action === 'check-in';
  if (![eventId, userId].every(id => /^[\w-]{1,128}$/.test(id)) ||
      (!checkIn && !['Approved', 'Rejected', 'Waitlisted'].includes(status))) {
    return res.status(400).json({ message: 'Invalid registration decision.' });
  }

  const event = db.collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(userId);
  const result = await db.runTransaction(async tx => {
    const [eventDoc, registrationDoc] = await tx.getAll(event, registration);
    if (eventDoc.get('organizerId') !== actor.uid) return 404;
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
    tx.update(registration, { status, updatedAt, seatReserved: status === 'Approved',
      ...(status === 'Waitlisted' ? { waitlistedAt: updatedAt } : {}),
    });
    tx.create(registration.collection('decisions').doc(), {
      actorId: actor.uid, previousStatus, status, decidedAt: updatedAt,
    });
    const notice = db.collection('users').doc(userId).collection('notifications').doc();
    tx.create(notice, {
      title: 'Registration updated',
      message: `Your registration status is now ${status.toLowerCase()}.`,
      eventId, read: false, createdAt: updatedAt,
    });
    return 204;
  });

  if (result === 404) return res.status(404).json({ message: 'Registration unavailable.' });
  if (result === 409) return res.status(409).json({ message: 'This registration cannot be changed from its current status.' });
  return res.sendStatus(204);
});

module.exports = router;
