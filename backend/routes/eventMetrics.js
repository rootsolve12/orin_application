const express = require('express');
const { requireWebOrganizer } = require('../middleware/webSession');

const router = express.Router();
const count = async query => (await query.count().get()).data().count;

router.post('/:eventId', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  if ((await event.get()).get('organizerId') !== actor.uid) return res.sendStatus(404);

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

module.exports = router;
