const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('../lib/deadline');
const { requireWebOrganizer } = require('../middleware/webSession');

const router = express.Router();

const roundTypes = new Set(['Submission', 'Quiz', 'Interview', 'Workshop', 'Presentation', 'Other']);

function roundIssues(rounds, registrationDeadline, eventEnd) {
  if (!Array.isArray(rounds) || rounds.length < 1 || rounds.length > 20) {
    return ['Add between 1 and 20 competition rounds.'];
  }
  return rounds.flatMap((round, index) => {
    const start = deadlineMillis(round?.startsAt);
    const end = deadlineMillis(round?.endsAt);
    const previousEnd = index ? deadlineMillis(rounds[index - 1]?.endsAt) : registrationDeadline;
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
  if (Object.hasOwn(event, 'roundDefinitions')) issues.push(...roundIssues(event.roundDefinitions, registrationDeadline, end));
  return issues;
}

router.post('/check', requireWebOrganizer, (req, res) => {
  const issues = publicationIssues(req.body ?? {}, Date.now());
  return res.json({ issues });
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
    if (data.roundSchemaVersion === 1) {
      const snapshot = await tx.get(event.collection('rounds').limit(21));
      const ordered = snapshot.docs.sort((first, second) => first.get('position') - second.get('position'));
      if (ordered.some((round, index) => round.get('position') !== index)) {
        return { status: 422, issues: ['Save the rounds in a consecutive order.'] };
      }
      data.roundDefinitions = ordered.map(round => round.data());
      rounds = ordered.map(round => round.get('name'));
    }
    const issues = publicationIssues(data, Date.now());
    if (issues.length) return { status: 422, issues };
    tx.update(event, { status: 'Published', publishedAt: FieldValue.serverTimestamp(), ...(rounds && { rounds }) });
    return { status: 204 };
  });
  if (result.issues) return res.status(result.status).json({ message: result.issues.join(' '), issues: result.issues });
  return res.sendStatus(result.status);
});

module.exports = router;
