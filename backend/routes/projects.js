const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('../lib/deadline');
const { requireWebOrganizer, requireWebSession } = require('../middleware/webSession');

const { canOperateEvent } = require('../lib/eventAccess');
const router = express.Router();
const idPattern = /^[\w-]{1,128}$/;
const submissionPattern = /^[\w-]{1,128}(?:~[\w-]{1,128})?$/;
const criterionKeys = ['innovation', 'technicalDepth', 'problemSolving', 'feasibility', 'impact', 'presentation'];

function parseProject(body, eventId, uid, roundId, existingPaths) {
  const { links, files, isFinalLock } = body ?? {};
  if (!Array.isArray(links) || !Array.isArray(files) || links.length > 12 || files.length > 10 ||
      !(links.length || files.length) || typeof isFinalLock !== 'boolean') return null;
  const safeLinks = [];
  for (const link of links) {
    if (typeof link?.url !== 'string' || link.url.length > 2048 || typeof link.type !== 'string' || link.type.length > 60) return null;
    try {
      const url = new URL(link.url);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      safeLinks.push({ type: link.type.trim(), url: url.href });
    } catch { return null; }
  }
  const safeFiles = [];
  for (const file of files) {
    const base = `submissions/${eventId}/${uid}/${roundId ? `rounds/${roundId}/` : ''}`;
    if (typeof file?.path !== 'string' || file.path.length > 700 ||
        !(existingPaths.has(file.path) || (file.path.startsWith(base) && /^[\w.-]+$/.test(file.path.slice(base.length)))) ||
        typeof file.name !== 'string' || !file.name.trim() || file.name.length > 220) return null;
    safeFiles.push({ path: file.path, name: file.name.trim() });
  }
  return { links: safeLinks, files: safeFiles, isFinalLock };
}

router.post('/:eventId', async (req, res) => {
  const { eventId } = req.params;
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.status(401).json({ message: 'Sign in to submit a project.' });
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const app = getApps()[0] ?? initializeApp();
  let user;
  try { user = await getAuth(app).verifyIdToken(bearer[1], true); }
  catch { return res.status(401).json({ message: 'Sign in to submit a project.' }); }
  if (user.email_verified !== true) return res.status(403).json({ message: 'Verify your email to submit a project.' });
  const event = getFirestore(app).collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(user.uid);
  const submissions = event.collection('submissions');
  const outcome = await event.firestore.runTransaction(async tx => {
    const [eventDoc, entry] = await tx.getAll(event, registration);
    if (!eventDoc.exists || entry.get('status') !== 'Approved') return { status: 403, message: 'Approved registration required.' };
    const data = eventDoc.data();
    const index = data.currentRoundIndex ?? 0;
    const roundSnapshot = data.roundSchemaVersion === 1
      ? await tx.get(event.collection('rounds').where('position', '==', index).limit(1)) : null;
    const round = roundSnapshot?.docs[0]?.data();
    const phase = roundSnapshot ? round?.type : data.rounds?.[index];
    const start = roundSnapshot ? deadlineMillis(round?.startsAt) : -Infinity;
    const deadline = deadlineMillis(roundSnapshot ? round?.endsAt : data.submissionDeadline || data.endDate);
    if (!['Active', 'Published'].includes(data.status) || phase !== 'Submission' ||
        !(start <= Date.now()) || !Number.isFinite(deadline) || deadline <= Date.now()) {
      return { status: 409, message: 'The submission round is closed.' };
    }
    const roundId = roundSnapshot?.docs[0]?.id;
    if (roundId && req.body?.roundId !== roundId) {
      return { status: 409, message: 'The active round changed. Reload your project workspace.' };
    }
    if (roundId && index > 0) {
      const previousRounds = await tx.get(event.collection('rounds').where('position', '<', index).orderBy('position', 'desc').limit(20));
      const qualifyingRound = previousRounds.docs.find(candidate => candidate.get('type') === 'Submission' && Number(candidate.get('cutoffCount')) > 0);
      if (qualifyingRound) {
        const source = await tx.get(submissions.doc(`${user.uid}~${qualifyingRound.id}`));
        const qualifier = source.exists ? source : await tx.get(submissions.doc(user.uid));
        if (qualifier.get('roundId') !== qualifyingRound.id || qualifier.get('status') !== 'Shortlisted') {
          return { status: 403, message: 'You must be shortlisted in the qualifying round before submitting here.' };
        }
      }
    }
    const legacy = submissions.doc(user.uid);
    const legacyDoc = await tx.get(legacy);
    const useLegacy = !roundId || (legacyDoc.exists && legacyDoc.get('roundId') === roundId);
    const submission = useLegacy ? legacy : submissions.doc(`${user.uid}~${roundId}`);
    const previous = useLegacy ? legacyDoc : await tx.get(submission);
    const existingPaths = new Set((previous.get('files') ?? []).map(file => file.path));
    const payload = parseProject(req.body, eventId, user.uid, roundId, existingPaths);
    if (!payload) return { status: 400, message: 'Add a valid HTTPS link or an uploaded file for this round.' };
    if (previous.get('isFinalLock') || previous.get('status') === 'Evaluated' || previous.get('status') === 'Shortlisted') {
      return { status: 409, message: 'This submission is already locked.' };
    }
    const versions = previous.get('versions') || [];
    if (versions.length >= 30) return { status: 409, message: 'This submission has reached its version limit.' };
    tx.set(submission, {
      ...payload, eventId, userId: user.uid,
      ...(roundId && { roundId, roundName: round.name }),
      status: payload.isFinalLock ? 'Submitted' : 'Draft',
      submittedAt: payload.isFinalLock ? FieldValue.serverTimestamp() : null,
      updatedAt: FieldValue.serverTimestamp(),
      versions: [...versions, { ...payload, timestamp: new Date().toISOString() }],
    });
    return { status: 200 };
  });
  return res.status(outcome.status).json(outcome.message ? { message: outcome.message } : {});
});

function readEvaluation(body, evaluatorId) {
  const { rubricScores, feedback, isShortlisted } = body ?? {};
  if (!rubricScores || Object.keys(rubricScores).length !== criterionKeys.length ||
      !criterionKeys.every(key => Number.isInteger(rubricScores[key]) && rubricScores[key] >= 0 && rubricScores[key] <= 10) ||
      typeof feedback !== 'string' || feedback.length > 4000 || typeof isShortlisted !== 'boolean') return null;
  return {
    rubricScores, feedback: feedback.trim(), isShortlisted, evaluatorId,
    totalScore: criterionKeys.reduce((total, key) => total + rubricScores[key], 0),
    evaluatedAt: FieldValue.serverTimestamp(),
  };
}

function writeEvaluation(tx, submission, evaluation) {
  const status = evaluation.isShortlisted ? 'Shortlisted' : 'Evaluated';
  tx.update(submission, { ...evaluation, status });
  tx.create(submission.collection('evaluations').doc(), evaluation);
}

async function canUpdateShortlist(tx, event, eventDoc, entry, evaluation) {
  const roundId = entry.get('roundId');
  const wasShortlisted = entry.get('status') === 'Shortlisted';
  if (!roundId || evaluation.isShortlisted === wasShortlisted) return true;

  const schedule = await tx.get(event.collection('rounds').orderBy('position').limit(20));
  const round = schedule.docs.find(item => item.id === roundId);
  const cutoff = Number(round?.get('cutoffCount'));
  if (!(cutoff > 0)) return true;
  const next = schedule.docs.find(item => item.get('type') === 'Submission' && item.get('position') > round.get('position'));
  if (next && (eventDoc.get('currentRoundIndex') ?? 0) >= next.get('position')) return false;
  if (!evaluation.isShortlisted) return true;

  const shortlisted = await tx.get(event.collection('submissions')
    .where('roundId', '==', roundId).where('status', '==', 'Shortlisted').limit(cutoff));
  return shortlisted.size < cutoff;
}

function assignmentRef(db, eventId, userId) {
  return db.collection('evaluationAssignments').doc(`${eventId}~${userId}`);
}

router.post('/:eventId/:userId/evaluate', requireWebOrganizer, async (req, res) => {
  const { eventId, userId } = req.params;
  const { db, actor } = req.orin;
  const evaluation = readEvaluation(req.body, actor.uid);
  if ((!idPattern.test(eventId) || !submissionPattern.test(userId)) || !evaluation) {
    return res.status(400).json({ message: 'Enter valid scores and feedback.' });
  }
  const event = db.collection('events').doc(eventId);
  const submission = event.collection('submissions').doc(userId);
  const assignment = assignmentRef(db, eventId, userId);
  const accepted = await db.runTransaction(async tx => {
    const [eventDoc, entry, review] = await tx.getAll(event, submission, assignment);
    if (!canOperateEvent(eventDoc, actor) || actor.uid === (entry.get('userId') ?? userId) || !entry.get('isFinalLock') ||
        eventDoc.get('status') === 'Completed') return false;
    if (!await canUpdateShortlist(tx, event, eventDoc, entry, evaluation)) return false;
    writeEvaluation(tx, submission, evaluation);
    if (review.get('status') === 'Assigned') tx.update(assignment, { status: 'Completed' });
    return true;
  });
  return accepted ? res.sendStatus(204) : res.status(409).json({ message: 'This project cannot be evaluated.' });
});

router.post('/:eventId/:userId/assign', requireWebOrganizer, async (req, res) => {
  const { eventId, userId } = req.params;
  const { db, actor } = req.orin;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if ((!idPattern.test(eventId) || !submissionPattern.test(userId)) || email.length > 254 || !email.includes('@')) {
    return res.status(400).json({ message: 'Enter a valid evaluator email address.' });
  }
  const event = db.collection('events').doc(eventId);
  if (!canOperateEvent(await event.get(), actor)) return res.sendStatus(404);
  let evaluator;
  try { evaluator = await getAuth(getApps()[0]).getUserByEmail(email); }
  catch (error) {
    if (error.code === 'auth/user-not-found') return res.status(404).json({ message: 'Verified evaluator account unavailable.' });
    throw error;
  }
  if (!evaluator.emailVerified || evaluator.disabled) {
    return res.status(409).json({ message: 'Choose an active, verified evaluator who did not submit this project.' });
  }

  const assigned = await db.runTransaction(async tx => {
    const [eventDoc, submission] = await tx.getAll(event, event.collection('submissions').doc(userId));
    if (!canOperateEvent(eventDoc, actor) || eventDoc.get('status') === 'Completed' ||
        evaluator.uid === (submission.get('userId') ?? userId) ||
        !submission.get('isFinalLock') || submission.get('evaluatedAt')) return false;
    tx.set(assignmentRef(db, eventId, userId), {
      eventId, submissionUid: userId, evaluatorId: evaluator.uid, organizerId: eventDoc.get('organizerId'),
      status: 'Assigned', assignedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
  return assigned ? res.sendStatus(204) : res.status(409).json({ message: 'This project cannot be assigned.' });
});

router.post('/evaluator/queue', requireWebSession, async (req, res) => {
  const { db, actor } = req.orin;
  const records = await db.collection('evaluationAssignments').where('evaluatorId', '==', actor.uid).limit(100).get();
  const assignments = await Promise.all(records.docs.map(async record => {
    const { eventId, submissionUid, status } = record.data();
    const event = db.collection('events').doc(eventId);
    const [eventDoc, project] = await db.getAll(event, event.collection('submissions').doc(submissionUid));
    if (!eventDoc.exists || !project.exists) return null;
    return {
      id: record.id, eventId, submissionUid, status, eventTitle: eventDoc.get('title'), roundName: project.get('roundName') ?? null,
      links: project.get('links') ?? [], files: project.get('files') ?? [],
      draft: status === 'Assigned' ? record.get('draft') ?? null : null,
      evaluation: status === 'Completed' && project.get('evaluatorId') === actor.uid
        ? { rubricScores: project.get('rubricScores'), feedback: project.get('feedback'), totalScore: project.get('totalScore') }
        : null,
    };
  }));
  return res.json({ assignments: assignments.filter(Boolean) });
});

router.post('/evaluator/:eventId/:userId', requireWebSession, async (req, res) => {
  const { eventId, userId } = req.params;
  const { actor, db } = req.orin;
  const conflict = req.body?.action === 'conflict';
  const draft = req.body?.action === 'draft';
  const evaluation = conflict ? null : readEvaluation(req.body, actor.uid);
  if ((!idPattern.test(eventId) || !submissionPattern.test(userId)) || (!conflict && !evaluation)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const submission = event.collection('submissions').doc(userId);
  const assignment = assignmentRef(db, eventId, userId);
  const status = await db.runTransaction(async tx => {
    const [eventDoc, entry, review] = await tx.getAll(event, submission, assignment);
    if (review.get('evaluatorId') !== actor.uid || actor.uid === (entry.get('userId') ?? userId) ||
        eventDoc.get('organizerId') !== review.get('organizerId')) return 404;
    if (eventDoc.get('status') === 'Completed' || review.get('status') !== 'Assigned' || !entry.get('isFinalLock')) return 409;
    if (draft) {
      const { rubricScores, feedback } = evaluation;
      tx.update(assignment, { draft: { rubricScores, feedback }, draftUpdatedAt: FieldValue.serverTimestamp() });
      return 204;
    }
    if (evaluation && !await canUpdateShortlist(tx, event, eventDoc, entry, evaluation)) return 409;
    if (evaluation) writeEvaluation(tx, submission, evaluation);
    tx.update(assignment, {
      status: conflict ? 'Conflict reported' : 'Completed',
      draft: FieldValue.delete(),
      draftUpdatedAt: FieldValue.delete(),
      decidedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return status === 204 ? res.sendStatus(204) : res.status(status).json({ message: 'This assignment is unavailable.' });
});

router.post('/:eventId/publish-results', requireWebOrganizer, async (req, res) => {
  const { eventId } = req.params;
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const { actor, db } = req.orin;
  const event = db.collection('events').doc(eventId);
  const published = await db.runTransaction(async tx => {
    const eventDoc = await tx.get(event);
    if (eventDoc.get('organizerId') !== actor.uid) return 404;
    if (eventDoc.get('resultsPublishedAt')) return 204;
    let finalEntries = event.collection('submissions').where('isFinalLock', '==', true);
    const authoredRounds = eventDoc.get('roundSchemaVersion') === 1;
    const lastSubmissionRound = authoredRounds
      ? (await tx.get(event.collection('rounds').orderBy('position').limit(20))).docs.findLast(round => round.get('type') === 'Submission')
      : null;
    if (lastSubmissionRound) finalEntries = finalEntries.where('roundId', '==', lastSubmissionRound.id);
    const snapshot = await tx.get(finalEntries.limit(401));
    if (snapshot.size > 400 || snapshot.docs.some(doc =>
      !Number.isInteger(doc.get('totalScore')) || !doc.get('evaluatedAt') || !doc.get('evaluatorId')
    )) return 409;
    if (snapshot.empty && (lastSubmissionRound || (!authoredRounds &&
      eventDoc.get('submissionType') !== 'None' && eventDoc.get('rounds')?.includes('Submission')))) return 409;

    const score = doc => doc.get('totalScore');
    const sorted = [...snapshot.docs].sort((first, second) => score(second) - score(first) || first.id.localeCompare(second.id));
    const publishedAt = FieldValue.serverTimestamp();
    let rank = 1;
    sorted.forEach((doc, index) => {
      if (index && score(doc) !== score(sorted[index - 1])) rank = index + 1;
      tx.create(event.collection('results').doc(doc.get('userId') ?? doc.id), { rank, score: score(doc), publishedAt });
    });
    if (sorted.length) tx.create(db.collection('resultNoticeJobs').doc(eventId), { createdAt: publishedAt });
    const rounds = eventDoc.get('rounds');
    tx.update(event, {
      status: 'Completed',
      currentRoundIndex: eventDoc.get('roundSchemaVersion') === 1 ? Math.max(0, (rounds?.length ?? 0) - 1) : Math.max(0, Array.isArray(rounds) ? rounds.findLastIndex(round => round === 'Certification' || round === 'Results') : 0),
      resultsPublishedAt: publishedAt,
    });
    return 204;
  });
  return published === 204 ? res.sendStatus(204) : res.status(published).json({ message: 'Finalize and score all submitted projects before publishing results.' });
});

module.exports = router;
