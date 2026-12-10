const express = require('express');
const { Timestamp } = require('firebase-admin/firestore');
const { requireWebOrganizer } = require('../middleware/webSession');

const { canOperateEvent } = require('../lib/eventAccess');
const router = express.Router();
const count = async query => (await query.count().get()).data().count;

router.post('/:eventId', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  if (!canOperateEvent(await event.get(), actor)) return res.sendStatus(404);

  const registrations = event.collection('registrations');
  const submissions = event.collection('submissions');
  const [requests, approved, attended, projects, evaluated, ranked] = await Promise.all([
    count(registrations),
    count(registrations.where('status', '==', 'Approved')),
    count(registrations.where('checkedIn', '==', true)),
    count(submissions.where('isFinalLock', '==', true)),
    count(submissions.where('status', 'in', ['Evaluated', 'Shortlisted'])),
    count(event.collection('results')),
  ]);
  return res.json({ requests, approved, attended, projects, evaluated, ranked });
});

router.post('/:eventId/trends', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const snapshot = await event.get();
  if (!canOperateEvent(snapshot, actor)) return res.sendStatus(404);

  const dayMillis = 86_400_000;
  const today = Math.floor(Date.now() / dayMillis) * dayMillis;
  const registrations = event.collection('registrations');
  const submissions = event.collection('submissions');
  const [series, rounds] = await Promise.all([
    Promise.all(Array.from({ length: 7 }, async (_, index) => {
      const start = today - (6 - index) * dayMillis;
      const entries = await count(registrations
        .where('registeredAt', '>=', Timestamp.fromMillis(start))
        .where('registeredAt', '<', Timestamp.fromMillis(start + dayMillis)));
      return { day: new Date(start).toISOString().slice(0, 10), entries };
    })),
    snapshot.get('roundSchemaVersion') === 1 ? event.collection('rounds').orderBy('position').limit(20).get() : null,
  ]);
  const byRound = await Promise.all((rounds?.docs ?? []).filter(round => round.get('type') === 'Submission').map(async round => {
    const history = submissions.where('roundId', '==', round.id);
    const [submitted, shortlisted] = await Promise.all([
      count(history.where('isFinalLock', '==', true)),
      count(history.where('status', '==', 'Shortlisted')),
    ]);
    return { id: round.id, name: round.get('name'), submitted, shortlisted };
  }));
  return res.json({ series, byRound });
});

module.exports = router;
