const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('../lib/deadline');
const { requireWebOrganizer, requireWebSession } = require('../middleware/webSession');
const { isEventOrganizer, resolveRoundName, resolveRoundType } = require('../lib/eventAccess');
const { addNotification } = require('../lib/notifications');

const router = express.Router();
const idPattern = /^[\w-]{1,128}$/;
const criterionKeys = ['innovation', 'technicalDepth', 'problemSolving', 'feasibility', 'impact', 'presentation'];

function parseProject(body, eventId, uid) {
  const { links, files, isFinalLock, roundId } = body ?? {};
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
    const base = `submissions/${eventId}/${uid}/`;
    if (typeof file?.path !== 'string' || !file.path.startsWith(base) || file.path.length > 700 ||
        !/^[\w.-]+$/.test(file.path.slice(base.length)) ||
        typeof file.name !== 'string' || !file.name.trim() || file.name.length > 220) return null;
    safeFiles.push({ path: file.path, name: file.name.trim() });
  }
  return {
    links: safeLinks,
    files: safeFiles,
    isFinalLock,
    ...(typeof roundId === 'string' && roundId.trim() ? { roundId: roundId.trim().slice(0, 128) } : {}),
  };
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
  const payload = parseProject(req.body, eventId, user.uid);
  if (!payload) return res.status(400).json({ message: 'Add a valid HTTPS link or an uploaded project file.' });

  const event = getFirestore(app).collection('events').doc(eventId);
  const registration = event.collection('registrations').doc(user.uid);
  const submission = event.collection('submissions').doc(user.uid);
  const outcome = await event.firestore.runTransaction(async tx => {
    const [eventDoc, entry, previous] = await tx.getAll(event, registration, submission);
    if (!eventDoc.exists || entry.get('status') !== 'Approved') return { status: 403, message: 'Approved registration required.' };
    const data = eventDoc.data();
    const currentRound = data.rounds?.[data.currentRoundIndex ?? 0];
    const phaseName = resolveRoundName(currentRound);
    const phaseType = resolveRoundType(currentRound);
    const isSubmissionPhase = phaseName === 'Submission' || phaseType === 'Submission';
    const roundDeadline = (currentRound && typeof currentRound === 'object' ? (currentRound.endDate || currentRound.deadline) : null);
    const deadline = deadlineMillis(roundDeadline || data.submissionDeadline || data.endDate);
    if (!['Active', 'Published', 'In Progress'].includes(data.status) || !isSubmissionPhase ||
        !Number.isFinite(deadline) || deadline <= Date.now()) {
      return { status: 409, message: 'The submission round is closed.' };
    }
    if (previous.get('isFinalLock') || previous.get('status') === 'Evaluated' || previous.get('status') === 'Shortlisted') {
      return { status: 409, message: 'This submission is already locked.' };
    }
    const versions = previous.get('versions') || [];
    if (versions.length >= 30) return { status: 409, message: 'This submission has reached its version limit.' };
    tx.set(submission, {
      ...payload, eventId, userId: user.uid,
      roundName: phaseName || 'Submission',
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

function assignmentRef(db, eventId, userId) {
  return db.collection('evaluationAssignments').doc(`${eventId}~${userId}`);
}

router.post('/:eventId/:userId/evaluate', requireWebOrganizer, async (req, res) => {
  const { eventId, userId } = req.params;
  const { db, actor } = req.orin;
  const evaluation = readEvaluation(req.body, actor.uid);
  if (![eventId, userId].every(id => idPattern.test(id)) || !evaluation) {
    return res.status(400).json({ message: 'Enter valid scores and feedback.' });
  }
  const event = db.collection('events').doc(eventId);
  const submission = event.collection('submissions').doc(userId);
  const assignment = assignmentRef(db, eventId, userId);
  const accepted = await db.runTransaction(async tx => {
    const [eventDoc, entry, review] = await tx.getAll(event, submission, assignment);
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid) || actor.uid === userId || !entry.get('isFinalLock') ||
        eventDoc.get('status') === 'Completed') return false;
    writeEvaluation(tx, submission, evaluation);
    if (review.get('status') === 'Assigned') tx.update(assignment, { status: 'Completed' });
    if (evaluation.isShortlisted) {
      addNotification(tx, db, userId, {
        title: 'Submission shortlisted',
        message: `Your submission for ${eventDoc.get('title') || 'your event'} has been shortlisted!`,
        eventId,
        type: 'shortlisted',
      });
    }
    return true;
  });
  return accepted ? res.sendStatus(204) : res.status(409).json({ message: 'This project cannot be evaluated.' });
});

router.post('/:eventId/:userId/assign', requireWebOrganizer, async (req, res) => {
  const { eventId, userId } = req.params;
  const { db, actor } = req.orin;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (![eventId, userId].every(id => idPattern.test(id)) || email.length > 254 || !email.includes('@')) {
    return res.status(400).json({ message: 'Enter a valid evaluator email address.' });
  }
  const event = db.collection('events').doc(eventId);
  const eventDocSnap = await event.get();
  if (!eventDocSnap.exists || !isEventOrganizer(eventDocSnap.data(), actor.uid)) return res.sendStatus(404);
  let evaluator;
  try { evaluator = await getAuth(getApps()[0]).getUserByEmail(email); }
  catch (error) {
    if (error.code === 'auth/user-not-found') return res.status(404).json({ message: 'Verified evaluator account unavailable.' });
    throw error;
  }
  if (evaluator.uid === userId || !evaluator.emailVerified || evaluator.disabled) {
    return res.status(409).json({ message: 'Choose an active, verified evaluator who did not submit this project.' });
  }

  const assigned = await db.runTransaction(async tx => {
    const [eventDoc, submission] = await tx.getAll(event, event.collection('submissions').doc(userId));
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid) || eventDoc.get('status') === 'Completed' ||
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
      id: record.id, eventId, submissionUid, status, eventTitle: eventDoc.get('title'),
      links: project.get('links') ?? [], files: project.get('files') ?? [],
    };
  }));
  return res.json({ assignments: assignments.filter(Boolean) });
});

router.post('/evaluator/:eventId/:userId', requireWebSession, async (req, res) => {
  const { eventId, userId } = req.params;
  const { actor, db } = req.orin;
  const conflict = req.body?.action === 'conflict';
  const evaluation = conflict ? null : readEvaluation(req.body, actor.uid);
  if (![eventId, userId].every(id => idPattern.test(id)) || (!conflict && !evaluation)) return res.sendStatus(400);
  const event = db.collection('events').doc(eventId);
  const submission = event.collection('submissions').doc(userId);
  const assignment = assignmentRef(db, eventId, userId);
  const status = await db.runTransaction(async tx => {
    const [eventDoc, entry, review] = await tx.getAll(event, submission, assignment);
    if (review.get('evaluatorId') !== actor.uid || actor.uid === userId ||
        eventDoc.get('organizerId') !== review.get('organizerId')) return 404;
    if (eventDoc.get('status') === 'Completed' || review.get('status') !== 'Assigned' || !entry.get('isFinalLock')) return 409;
    if (evaluation) writeEvaluation(tx, submission, evaluation);
    tx.update(assignment, {
      status: conflict ? 'Conflict reported' : 'Completed',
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
    if (!eventDoc.exists || !isEventOrganizer(eventDoc.data(), actor.uid)) return 404;
    if (eventDoc.get('resultsPublishedAt')) return 204;
    const snapshot = await tx.get(event.collection('submissions').where('isFinalLock', '==', true).limit(401));
    if (snapshot.size > 400 || snapshot.docs.some(doc =>
      !Number.isInteger(doc.get('totalScore')) || !doc.get('evaluatedAt') || !doc.get('evaluatorId')
    )) return 409;
    const rounds = eventDoc.get('rounds');
    const hasSubmissionRound = Array.isArray(rounds) && rounds.some(r => resolveRoundName(r) === 'Submission' || resolveRoundType(r) === 'Submission');
    if (snapshot.empty && eventDoc.get('submissionType') !== 'None' && hasSubmissionRound) return 409;

    const score = doc => doc.get('totalScore');
    const sorted = [...snapshot.docs].sort((first, second) => score(second) - score(first) || first.id.localeCompare(second.id));
    const publishedAt = FieldValue.serverTimestamp();
    const eventTitle = eventDoc.get('title') || 'your event';
    let rank = 1;
    sorted.forEach((doc, index) => {
      if (index && score(doc) !== score(sorted[index - 1])) rank = index + 1;
      tx.create(event.collection('results').doc(doc.id), { rank, score: score(doc), publishedAt });
      addNotification(tx, db, doc.id, {
        title: 'Results published',
        message: `Final results for ${eventTitle} are live! You ranked #${rank} (${score(doc)}/60).`,
        eventId,
        type: 'results-published',
      });
    });
    const lastResultIdx = Array.isArray(rounds)
      ? rounds.findLastIndex(round => {
          const name = resolveRoundName(round);
          const type = resolveRoundType(round);
          return name === 'Certification' || name === 'Results' || type === 'Certification' || type === 'Results';
        })
      : 0;
    tx.update(event, {
      status: 'Completed',
      currentRoundIndex: Math.max(0, lastResultIdx),
      resultsPublishedAt: publishedAt,
    });
    return 204;
  });
  return published === 204 ? res.sendStatus(204) : res.status(published).json({ message: 'Finalize and score all submitted projects before publishing results.' });
});

module.exports = router;
