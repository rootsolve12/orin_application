const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('../lib/deadline');
const { scheduleRoundNotices } = require('../lib/roundNotices');
const { requireWebOrganizer, requireWebSession } = require('../middleware/webSession');

const router = express.Router();

const roundTypes = new Set(['Submission', 'Quiz', 'Interview', 'Workshop', 'Presentation', 'Other']);

function roundIssues(rounds, firstStart, eventEnd) {
  if (!Array.isArray(rounds) || rounds.length < 1 || rounds.length > 20) {
    return ['Add between 1 and 20 competition rounds.'];
  }
  return rounds.flatMap((round, index) => {
    const start = deadlineMillis(round?.startsAt);
    const end = deadlineMillis(round?.endsAt);
    const previousEnd = index ? deadlineMillis(rounds[index - 1]?.endsAt) : firstStart;
    const cutoff = String(round?.cutoffCount ?? '');
    const url = round?.actionUrl;
    let validUrl = !url;
    if (url && typeof url === 'string' && url.length <= 2048) {
      try {
        const parsed = new URL(url);
        validUrl = parsed.protocol === 'https:' && !parsed.username && !parsed.password;
      } catch { validUrl = false; }
    }
    if (typeof round?.name !== 'string' || !round.name.trim() || round.name.length > 100 ||
        !roundTypes.has(round.type) || typeof round.instructions !== 'string' || round.instructions.length > 5000 ||
        !Number.isFinite(start) || !Number.isFinite(end) || end <= start || start < previousEnd || end > eventEnd ||
        (cutoff && (!/^\d+$/.test(cutoff) || Number(cutoff) < 1 || Number(cutoff) > 100000)) || !validUrl) {
      return [`Round ${index + 1} needs a name, valid type and dates in sequence. Use HTTPS for action links and a positive cutoff when supplied.`];
    }
    return [];
  });
}

function publicationIssues(event, now) {
  const issues = [];
  if (typeof event.title !== 'string' || !event.title.trim()) issues.push('Enter an event title.');
  if (typeof event.description !== 'string' || !event.description.trim()) issues.push('Describe the event.');
  const start = deadlineMillis(event.date);
  const end = deadlineMillis(event.endDate || event.date);
  const registrationDeadline = deadlineMillis(event.registrationDeadline);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end <= now) {
    issues.push('Enter a valid schedule that ends in the future.');
  }
  if (!Number.isFinite(registrationDeadline) || registrationDeadline <= now || registrationDeadline > start) {
    issues.push('Set a future registration deadline on or before the event start date.');
  }
  const capacity = Number(event.maxCapacity ?? 0);
  if (!Number.isSafeInteger(capacity) || capacity < 0 || capacity < (event.registeredCount ?? 0) && capacity !== 0) {
    issues.push('Capacity must be a whole number that accommodates existing registrations.');
  }
  if (!['Online', 'Offline', 'Hybrid'].includes(event.mode)) issues.push('Choose an event format.');
  if (['Offline', 'Hybrid'].includes(event.mode) && (typeof event.location !== 'string' || !event.location.trim())) {
    issues.push('Add the city or venue for in-person attendance.');
  }
  if (event.isTeamEvent) {
    const minimum = Number(event.minTeamSize);
    const maximum = Number(event.maxTeamSize);
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 1 || maximum < minimum || maximum > 20) {
      issues.push('Team sizes must be between 1 and 20, with the minimum below or equal to the maximum.');
    }
  }
  if (Object.hasOwn(event, 'roundDefinitions')) issues.push(...roundIssues(event.roundDefinitions, Math.max(start, registrationDeadline), end));
  return issues;
}

router.post('/check', requireWebOrganizer, (req, res) => {
  const issues = publicationIssues(req.body ?? {}, Date.now());
  return res.json({ issues });
});

router.post('/:eventId/view', requireWebSession, async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const viewer = event.collection('viewers').doc(actor.uid);
  const views = await db.runTransaction(async tx => {
    const [snapshot, previous] = await tx.getAll(event, viewer);
    if (!['Active', 'Published'].includes(snapshot.get('status'))) return null;
    const current = snapshot.get('viewCount') ?? 0;
    if (previous.exists) return current;
    tx.create(viewer, { viewedAt: FieldValue.serverTimestamp() });
    tx.update(event, { viewCount: current + 1 });
    return current + 1;
  });
  return views === null ? res.sendStatus(404) : res.json({ views });
});

router.post('/:eventId/publish', requireWebOrganizer, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  if (!/^[\w-]{1,128}$/.test(eventId)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (snapshot.get('organizerId') !== actor.uid) return { status: 404 };
    const data = snapshot.data();
    if (data.status === 'Published') return { status: 204 };
    if (!['Draft', 'Paused'].includes(data.status) || data.moderationStatus === 'Paused') return { status: 409 };
    let rounds;
    let authored;
    if (data.roundSchemaVersion === 1) {
      const snapshot = await tx.get(event.collection('rounds').limit(21));
      const ordered = snapshot.docs.sort((first, second) => first.get('position') - second.get('position'));
      if (ordered.some((round, index) => round.get('position') !== index || !/^[\w-]{1,128}$/.test(round.id))) {
        return { status: 422, issues: ['Save the rounds in a consecutive order.'] };
      }
      authored = ordered;
      data.roundDefinitions = ordered.map(round => round.data());
      rounds = ordered.map(round => round.get('name'));
    }
    const now = Date.now();
    const issues = publicationIssues(data, now);
    if (issues.length) return { status: 422, issues };
    if (authored && !data.publishedAt) scheduleRoundNotices(tx, db, eventId, authored, now);
    tx.update(event, { status: 'Published', publishedAt: FieldValue.serverTimestamp(), ...(rounds && { rounds }) });
    return { status: 204 };
  });
  if (result.issues) return res.status(result.status).json({ message: result.issues.join(' '), issues: result.issues });
  return res.sendStatus(result.status);
});

module.exports = router;
