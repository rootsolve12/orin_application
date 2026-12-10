const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const { requireWebOrganizer } = require('../middleware/webSession');

const { changeSeat } = require('../lib/registrationCapacity');
const { addNotification } = require('../lib/notifications');
const { canOperateEvent } = require('../lib/eventAccess');
const router = express.Router();
const transitions = {
  Pending: ['Approved', 'Rejected', 'Waitlisted'],
  Waitlisted: ['Approved', 'Rejected'],
};

const isId = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const isDecision = status => ['Approved', 'Rejected', 'Waitlisted'].includes(status);

async function decide({ actor, db }, eventId, userId, status, checkIn = false) {
  const event = db.collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(userId);
  return db.runTransaction(async tx => {
    const [eventDoc, registrationDoc] = await tx.getAll(event, registration);
    if (!canOperateEvent(eventDoc, actor)) return 404;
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
    addNotification(tx, db, userId, {
      title: 'Registration updated',
      message: `Your registration status is now ${status.toLowerCase()}.`,
      eventId,
    });
    return 204;
  });

}

router.post('/:eventId/bulk-decisions', requireWebOrganizer, async (req, res) => {
  const { eventId } = req.params;
  const { userIds, status } = req.body ?? {};
  if (!isId(eventId) || !Array.isArray(userIds) || userIds.length < 1 || userIds.length > 25 ||
      !userIds.every(isId) || new Set(userIds).size !== userIds.length || !isDecision(status)) {
    return res.status(400).json({ message: 'Select up to 25 unique registrations and a valid decision.' });
  }
  const { actor, db } = req.orin;
  const event = await db.collection('events').doc(eventId).get();
  if (!canOperateEvent(event, actor)) return res.sendStatus(404);
  const results = [];
  for (const userId of userIds) {
    try {
      results.push({ userId, code: await decide(req.orin, eventId, userId, status) });
    } catch {
      results.push({ userId, code: 500 });
    }
  }
  return res.json({ results });
});

router.post('/:eventId/:userId', requireWebOrganizer, async (req, res) => {
  const { eventId, userId } = req.params;
  const status = req.body?.status;
  const checkIn = req.body?.action === 'check-in';
  if (!isId(eventId) || !isId(userId) || (!checkIn && !isDecision(status))) {
    return res.status(400).json({ message: 'Invalid registration decision.' });
  }
  const result = await decide(req.orin, eventId, userId, status, checkIn);
  if (result === 404) return res.status(404).json({ message: 'Registration unavailable.' });
  if (result === 409) return res.status(409).json({ message: 'This registration cannot be changed from its current status.' });
  return res.sendStatus(204);
});

module.exports = router;
