const express = require('express');
const { requireWebOrganizer } = require('../middleware/webSession');
const { isEventOrganizer, resolveRoundName } = require('../lib/eventAccess');

const router = express.Router();
const count = async query => (await query.count().get()).data().count;

function toDateKey(val) {
  if (!val) return null;
  let d = null;
  if (typeof val.toDate === 'function') d = val.toDate();
  else if (typeof val.seconds === 'number') d = new Date(val.seconds * 1000);
  else d = new Date(val);
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

router.post('/:eventId', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const eventSnap = await event.get();
  if (!eventSnap.exists || !isEventOrganizer(eventSnap.data(), actor.uid)) return res.sendStatus(404);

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

router.post('/:eventId/details', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const eventRef = db.collection('events').doc(eventId);
  const eventDoc = await eventRef.get();
  if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid)) return res.sendStatus(404);

  const [regsSnap, subsSnap, resultsSnap, roundsSnap, certsSnap] = await Promise.all([
    eventRef.collection('registrations').get(),
    eventRef.collection('submissions').get(),
    eventRef.collection('results').get(),
    eventRef.collection('rounds').orderBy('order', 'asc').get(),
    db.collection('certificates').where('eventId', '==', eventId).get(),
  ]);

  const regs = regsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const subs = subsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const rounds = !roundsSnap.empty
    ? roundsSnap.docs.map(d => d.data())
    : (Array.isArray(eventDoc.get('rounds')) ? eventDoc.get('rounds') : []);

  // Registration trend by day
  const trendMap = new Map();
  regs.forEach(reg => {
    const key = toDateKey(reg.registeredAt);
    if (!key) return;
    trendMap.set(key, (trendMap.get(key) || 0) + 1);
  });
  const trend = [...trendMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, countVal]) => ({ date, count: countVal }));

  // Drop-off funnel across real stages/rounds
  const totalRegistered = regs.length;
  const approvedCount = regs.filter(r => r.status === 'Approved').length;
  const checkedInCount = regs.filter(r => r.checkedIn === true).length;
  const draftOrSubmitted = subs.length;
  const finalSubmitted = subs.filter(s => s.isFinalLock === true).length;
  const shortlistedCount = subs.filter(s => s.status === 'Shortlisted').length;
  const evaluatedCount = subs.filter(s => s.status === 'Evaluated' || s.status === 'Shortlisted').length;
  const completedCount = resultsSnap.size || certsSnap.size;

  const funnel = [
    { stage: 'Registered', count: totalRegistered },
    { stage: 'Approved', count: approvedCount },
    ...(rounds.length > 0
      ? rounds.map((round, idx) => {
          const name = resolveRoundName(round) || `Round ${idx + 1}`;
          const lower = name.toLowerCase();
          if (lower.includes('regist') || lower.includes('screen')) return { stage: name, count: approvedCount };
          if (lower.includes('submit') || lower.includes('project') || round.type === 'Submission') return { stage: name, count: finalSubmitted || draftOrSubmitted };
          if (lower.includes('shortlist')) return { stage: name, count: shortlistedCount };
          if (lower.includes('review') || lower.includes('eval') || round.type === 'Review') return { stage: name, count: evaluatedCount };
          if (lower.includes('result') || lower.includes('cert')) return { stage: name, count: completedCount };
          return { stage: name, count: Math.max(finalSubmitted, checkedInCount) };
        })
      : [
          { stage: 'Submitted', count: finalSubmitted },
          { stage: 'Shortlisted', count: shortlistedCount },
        ]),
    { stage: 'Completed / Recognized', count: completedCount },
  ];

  // Participant breakdown (domain / branch, year, userType)
  const byYear = {};
  const byDomain = {};
  const byStatus = {};
  regs.forEach(reg => {
    const rd = reg.formData?.registrationData || {};
    const year = String(rd.gradYear || 'Unspecified');
    const domain = String(rd.domain || rd.course || 'Unspecified');
    const st = String(reg.status || 'Pending');
    byYear[year] = (byYear[year] || 0) + 1;
    byDomain[domain] = (byDomain[domain] || 0) + 1;
    byStatus[st] = (byStatus[st] || 0) + 1;
  });

  return res.json({
    counts: {
      requests: totalRegistered,
      approved: approvedCount,
      attended: checkedInCount,
      projects: finalSubmitted,
      evaluated: evaluatedCount,
      ranked: resultsSnap.size,
      shortlisted: shortlistedCount,
      certificates: certsSnap.size,
    },
    trend,
    funnel,
    demographics: { byYear, byDomain, byStatus },
  });
});

module.exports = router;
