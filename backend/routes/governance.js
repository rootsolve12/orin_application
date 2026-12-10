const express = require('express');
const { createHash } = require('node:crypto');
const { getApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { AggregateField, FieldValue } = require('firebase-admin/firestore');
const { requireWebSession } = require('../middleware/webSession');
const { collegePolicyKey, collegeSuspended } = require('../lib/collegeAccess');

const router = express.Router();

router.use(requireWebSession);

router.post('/college-request', async (req, res) => {
  const { db, actor } = req.orin;
  const snapshot = await db.collection('collegeAdminRequests').doc(actor.uid).get();
  return res.json({ status: snapshot.get('status') ?? null, college: snapshot.get('college') ?? null });
});

router.post('/college-request/submit', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role && actor.role !== 'participant') return res.sendStatus(403);
  const { college, reason } = req.body ?? {};
  if (typeof college !== 'string' || typeof reason !== 'string' ||
      !collegePolicyKey(college.trim()) || reason.trim().length < 10 || reason.trim().length > 1500) {
    return res.status(400).json({ message: 'Enter the official college name and explain your affiliation.' });
  }
  const request = db.collection('collegeAdminRequests').doc(actor.uid);
  const result = await db.runTransaction(async tx => {
    if ((await tx.get(request)).exists) return 409;
    tx.create(request, {
      college: college.trim().replace(/\s+/g, ' '), reason: reason.trim(), email: actor.email ?? null,
      status: 'Pending', submittedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return result === 204 ? res.sendStatus(204) : res.status(409).json({ message: 'You already have a college application.' });
});

router.use(async (req, res, next) => {
  const { actor, db } = req.orin;
  if (actor.role !== 'admin' && !(actor.role === 'institution' && typeof actor.verifiedInstitution === 'string' && actor.verifiedInstitution.trim())) {
    return res.status(403).json({ message: 'Governance access required.' });
  }
  if (actor.role === 'institution' && await collegeSuspended(db, actor.verifiedInstitution)) {
    return res.status(403).json({ message: 'This college’s administration access is suspended.' });
  }
  return next();
});

function audit(db, actorId, data) {
  return db.collection('governanceAudit').add({ actorId, ...data, recordedAt: FieldValue.serverTimestamp() });
}

router.post('/overview', async (req, res) => {
  const { db, actor } = req.orin;
  const administrator = actor.role === 'admin';
  const auth = getAuth(getApp());
  const collegeScope = administrator && typeof req.body?.college === 'string' && req.body.college.length <= 160
    ? req.body.college : administrator ? '' : actor.verifiedInstitution;
  const eventSource = collegeScope ? db.collection('events').where('institutionScope', '==', collegeScope) : db.collection('events');
  const [applications, events, tickets, accounts, decisions, privacy] = await Promise.all([
    db.collection('users').where('organizerInterest', '==', true).limit(100).get(),
    eventSource.limit(100).get(),
    administrator ? db.collection('tickets').limit(100).get() : null,
    administrator ? auth.listUsers(100) : null,
    administrator ? db.collection('governanceAudit').orderBy('recordedAt', 'desc').limit(60).get() : null,
    administrator ? db.collection('privacyRequests').limit(100).get() : null,
  ]);
  const candidates = applications.empty ? { users: [] }
    : await auth.getUsers(applications.docs.map(doc => ({ uid: doc.id })));
  const [collegeRows, collegeRequests, eventFlags] = administrator ? await Promise.all([
    db.collection('colleges').limit(100).get(),
    db.collection('collegeAdminRequests').where('status', 'in', ['Pending', 'Approving']).limit(100).get(),
    db.collection('eventModeration').where('status', '==', 'Open').limit(100).get(),
  ]) : [null, null, null];
  const collegeOptions = new Set(collegeRows?.docs.map(doc => doc.get('name')) ?? []);
  if (administrator) {
    for (const event of events.docs) {
      if (event.get('institutionScope')) collegeOptions.add(event.get('institutionScope'));
    }
  }
  const eventRows = events.docs.map(doc => ({
    id: doc.id, title: doc.get('title'), status: doc.get('status'), institution: doc.get('institutionScope') ?? '',
    registered: doc.get('registeredCount') ?? 0,
    round: doc.get('rounds')?.[doc.get('currentRoundIndex') ?? 0] ?? null,
    issue: doc.get('moderationStatus') ?? null,
  }));
  const applicationStatus = new Map(applications.docs.map(doc => [doc.id, doc.get('organizerDecision')?.status]));
  const inScope = candidates.users.filter(user => user.emailVerified && !user.disabled &&
    (administrator || user.customClaims?.verifiedInstitution === actor.verifiedInstitution));
  const organizerEntry = user => ({
    id: user.uid, name: user.displayName ?? '', email: user.email, status: applicationStatus.get(user.uid) ?? 'Pending',
  });
  return res.json({
    scope: collegeScope,
    eventFlags: eventFlags?.docs.map(doc => ({
      eventId: doc.id, title: doc.get('title'), reason: doc.get('reason'),
    })) ?? [],
    collegeRequests: collegeRequests?.docs.map(doc => ({
      id: doc.id, college: doc.get('college'), reason: doc.get('reason'), email: doc.get('email'), status: doc.get('status'),
    })) ?? [],
    colleges: [...collegeOptions].sort((first, second) => first.localeCompare(second)),
    institution: administrator ? null : actor.verifiedInstitution,
    organizerDirectory: inScope.filter(user => user.customClaims?.role === 'organizer' || applicationStatus.get(user.uid) === 'Revoking')
      .map(organizerEntry),
    applicants: inScope.filter(user => {
      const status = applicationStatus.get(user.uid);
      return status === 'Approving' || (!status && (user.customClaims?.role ?? 'participant') === 'participant');
    }).map(organizerEntry),
    events: eventRows,
    tickets: tickets?.docs.map(doc => ({ id: doc.id, subject: doc.get('subject'), description: doc.get('description'), status: doc.get('status') })) ?? [],
    accounts: accounts?.users.map(user => ({
      id: user.uid, email: user.email, role: user.customClaims?.role ?? 'participant',
      disabled: user.disabled, canSuspend: user.uid !== actor.uid && user.customClaims?.role !== 'admin',
    })) ?? [],
    privacyRequests: privacy?.docs.map(doc => ({ id: doc.id, email: doc.get('email'), status: doc.get('status') })) ?? [],
    audit: decisions?.docs.map(doc => ({
      id: doc.id, action: doc.get('action'), targetId: doc.get('targetId'), actorId: doc.get('actorId'),
      recordedAt: doc.get('recordedAt')?.toDate().toISOString(),
    })) ?? [],
  });
});

router.post('/colleges', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const query = db.collection('colleges').where('status', 'in', ['Verified', 'Suspended']).orderBy('name');
  const last = typeof req.body?.after === 'string' && /^[a-f0-9]{32}$/.test(req.body.after)
    ? await db.collection('colleges').doc(req.body.after).get() : null;
  const snapshot = await (last?.exists ? query.startAfter(last) : query).limit(25).get();
  const colleges = await Promise.all(snapshot.docs.map(async doc => {
    const name = doc.get('name');
    const [events, organizers, admin] = await Promise.all([
      db.collection('events').where('institutionScope', '==', name)
        .aggregate({ events: AggregateField.count(), registrations: AggregateField.sum('registeredCount') }).get(),
      db.collection('users').where('organizerDecision.institution', '==', name)
        .where('organizerDecision.status', '==', 'Approved').count().get(),
      getAuth(getApp()).getUsers([{ uid: doc.get('adminUid') }]),
    ]);
    return { id: doc.id, name, status: doc.get('status'), administrator: admin.users[0]?.email ?? '',
      ...events.data(), approvedOrganizers: organizers.data().count };
  }));
  return res.json({ colleges, next: snapshot.size === 25 ? snapshot.docs.at(-1).id : null });
});

router.post('/colleges/:id/suspension', async (req, res) => {
  const { actor, db } = req.orin;
  const { id } = req.params;
  const { suspended } = req.body ?? {};
  if (actor.role !== 'admin') return res.sendStatus(403);
  if (!/^[a-f0-9]{32}$/.test(id) || typeof suspended !== 'boolean') return res.sendStatus(400);
  const college = db.collection('colleges').doc(id);
  const code = await db.runTransaction(async tx => {
    const current = await tx.get(college);
    if (!['Verified', 'Suspended'].includes(current.get('status'))) return 404;
    const key = collegePolicyKey(current.get('name'));
    if (!key) return 409;
    const status = suspended ? 'Suspended' : 'Verified';
    if (current.get('status') === status) return 204;
    const now = FieldValue.serverTimestamp();
    tx.update(college, { status, updatedAt: now });
    tx.set(db.collection('collegePolicies').doc(key), { suspended, updatedAt: now });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: suspended ? 'college-suspended' : 'college-restored', recordedAt: now,
    });
    return 204;
  });
  return res.sendStatus(code);
});

router.post('/college-requests/:uid/:decision', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid, decision } = req.params;
  if (actor.role !== 'admin') return res.sendStatus(403);
  if (!/^[\w-]{1,128}$/.test(uid) || !['approve', 'reject'].includes(decision) || uid === actor.uid) return res.sendStatus(400);
  const request = db.collection('collegeAdminRequests').doc(uid);
  const auth = getAuth(getApp());
  const { users: [applicant] } = await auth.getUsers([{ uid }]);
  if (!applicant || !applicant.emailVerified || applicant.disabled) return res.sendStatus(404);

  const outcome = await db.runTransaction(async tx => {
    const entry = await tx.get(request);
    if (!entry.exists) return { status: 404 };
    const status = entry.get('status');
    if (decision === 'reject') {
      if (status === 'Rejected') return { status: 204 };
      if (status !== 'Pending') return { status: 409 };
      tx.update(request, { status: 'Rejected', reviewedAt: FieldValue.serverTimestamp() });
      tx.create(db.collection('governanceAudit').doc(), {
        actorId: actor.uid, targetId: uid, action: 'college-admin-rejected', recordedAt: FieldValue.serverTimestamp(),
      });
      return { status: 204 };
    }
    if (status === 'Approved') return { status: 204 };
    if (!['Pending', 'Approving'].includes(status)) return { status: 409 };
    const name = entry.get('college');
    const collegeId = createHash('sha256').update(name.normalize('NFKC').toLowerCase()).digest('hex').slice(0, 32);
    const college = db.collection('colleges').doc(collegeId);
    const existing = await tx.get(college);
    const role = applicant.customClaims?.role ?? 'participant';
    if (role !== 'participant' && !(status === 'Approving' && role === 'institution' &&
      applicant.customClaims?.verifiedInstitution === name)) return { status: 409 };
    if (existing.exists && existing.get('adminUid') !== uid) return { status: 409 };
    if (!existing.exists) tx.create(college, { name, adminUid: uid, status: 'Pending', createdAt: FieldValue.serverTimestamp() });
    if (status === 'Pending') tx.update(request, { status: 'Approving' });
    return { status: 202, college, name };
  });
  if (outcome.status !== 202) return res.sendStatus(outcome.status);

  // Keep the request recoverable if the external claims write is interrupted.
  await auth.setCustomUserClaims(uid, { ...applicant.customClaims, role: 'institution', verifiedInstitution: outcome.name });
  await db.runTransaction(async tx => {
    if ((await tx.get(request)).get('status') !== 'Approving') return;
    tx.update(request, { status: 'Approved', reviewedAt: FieldValue.serverTimestamp() });
    tx.update(outcome.college, { status: 'Verified' });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: uid, action: 'college-admin-approved', recordedAt: FieldValue.serverTimestamp(),
    });
  });
  return res.sendStatus(204);
});

router.post('/organizers/:uid/:decision', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid, decision } = req.params;
  if (actor.role !== 'institution') return res.sendStatus(403);
  if (!/^[\w-]{1,128}$/.test(uid) || !['approve', 'reject', 'revoke'].includes(decision)) return res.sendStatus(400);
  const auth = getAuth(getApp());
  const { users: [account] } = await auth.getUsers([{ uid }]);
  if (!account || !account.emailVerified || account.disabled ||
      account.customClaims?.verifiedInstitution !== actor.verifiedInstitution) return res.sendStatus(404);
  const profile = db.collection('users').doc(uid);
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  const role = account.customClaims?.role ?? 'participant';
  const finalStatus = { approve: 'Approved', reject: 'Rejected', revoke: 'Revoked' }[decision];
  const inProgress = decision === 'approve' ? 'Approving' : 'Revoking';
  const change = decision === 'revoke' ? 'participant' : 'organizer';
  const actorId = actor.uid;
  const record = db.collection('governanceAudit').doc();
  const auditFields = { actorId, targetId: uid, action: `organizer-${finalStatus.toLowerCase()}`, recordedAt: FieldValue.serverTimestamp() };

  const outcome = await db.runTransaction(async tx => {
    const applicant = await tx.get(profile);
    const current = applicant.get('organizerDecision');
    if (!applicant.exists || applicant.get('organizerInterest') !== true) return 404;
    if (current?.status === finalStatus) return 204;
    if (decision !== 'reject' && current?.status === inProgress) return 202;
    if (['Approving', 'Revoking', 'Rejected', 'Revoked'].includes(current?.status)) return 409;
    if (decision === 'revoke' ? role !== 'organizer' : role !== 'participant') return 409;

    tx.update(profile, { organizerDecision: { status: decision === 'reject' ? finalStatus : inProgress, note } });
    if (decision === 'reject') tx.create(record, auditFields);
    return decision === 'reject' ? 204 : 202;
  });
  if (outcome !== 202) return res.sendStatus(outcome);

  const latest = await auth.getUser(uid);
  if (latest.disabled || latest.customClaims?.verifiedInstitution !== actor.verifiedInstitution) return res.sendStatus(409);
  await auth.setCustomUserClaims(uid, { ...latest.customClaims, role: change });
  if (decision === 'revoke') await auth.revokeRefreshTokens(uid);
  await db.runTransaction(async tx => {
    const profileDoc = await tx.get(profile);
    const current = profileDoc.get('organizerDecision');
    if (current?.status !== inProgress) return;
    tx.update(profile, { organizerDecision: { status: finalStatus, note: current.note, institution: actor.verifiedInstitution } });
    tx.create(record, auditFields);
  });
  return res.sendStatus(204);
});

router.post('/accounts/:uid/suspension', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  if (actor.role !== 'admin' || uid === actor.uid) return res.sendStatus(403);
  if (!/^[\w-]{1,128}$/.test(uid) || typeof req.body?.disabled !== 'boolean') return res.sendStatus(400);
  const auth = getAuth(getApp());
  const { users: [account] } = await auth.getUsers([{ uid }]);
  if (!account) return res.sendStatus(404);
  if (account.customClaims?.role === 'admin') return res.sendStatus(403);
  const disabled = req.body.disabled;
  await auth.updateUser(uid, { disabled });
  if (disabled) await auth.revokeRefreshTokens(uid);
  await audit(db, actor.uid, { action: disabled ? 'account-suspended' : 'account-restored', targetId: uid });
  return res.sendStatus(204);
});

router.post('/events/:id/moderation/:action', async (req, res) => {
  const { db, actor } = req.orin;
  const { id, action } = req.params;
  if (actor.role !== 'admin') return res.sendStatus(403);
  if (!/^[\w-]{1,128}$/.test(id) || !['flag', 'dismiss', 'unpublish'].includes(action)) return res.sendStatus(400);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (action === 'flag' && (!reason || reason.length > 1200)) {
    return res.status(400).json({ message: 'Enter a flag reason of up to 1,200 characters.' });
  }
  const event = db.collection('events').doc(id);
  const flag = db.collection('eventModeration').doc(id);
  const updated = await db.runTransaction(async tx => {
    const [snapshot, flagDoc] = await tx.getAll(event, flag);
    if (!snapshot.exists) return 404;
    const status = flagDoc.get('status');
    const decision = { flag: 'Open', dismiss: 'Dismissed', unpublish: 'Unpublished' }[action];
    if (status === decision) return 204;
    if (action !== 'flag' && status !== 'Open') return 409;
    if (action === 'unpublish') {
      if (!['Active', 'Published', 'Paused'].includes(snapshot.get('status'))) return 409;
      tx.update(event, { status: 'Paused', moderationStatus: 'Paused' });
    }
    const now = FieldValue.serverTimestamp();
    tx.set(flag, { status: decision, title: snapshot.get('title') ?? '', updatedAt: now,
      ...(action === 'flag' ? { reason, flaggedBy: actor.uid } : { reviewedBy: actor.uid }),
    }, { merge: true });
    const actions = { flag: 'event-flagged', dismiss: 'event-flag-dismissed', unpublish: 'event-unpublished' };
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: actions[action], recordedAt: now,
    });
    return 204;
  });
  return res.sendStatus(updated);
});

router.post('/events/:id/pause', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!/^[\w-]{1,128}$/.test(id)) return res.sendStatus(400);
  const event = db.collection('events').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists) return 404;
    if (snapshot.get('moderationStatus') === 'Paused') return 204;
    if (!['Active', 'Published'].includes(snapshot.get('status'))) return 409;
    tx.update(event, { status: 'Paused', moderationStatus: 'Paused' });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: 'event-paused', recordedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

router.post('/tickets/:id/close', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!/^[\w-]{1,128}$/.test(id)) return res.sendStatus(400);
  const ticket = db.collection('tickets').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ticket);
    if (!snapshot.exists) return 404;
    if (snapshot.get('status') === 'Closed') return 204;
    tx.update(ticket, { status: 'Closed', closedAt: FieldValue.serverTimestamp() });
    tx.create(db.collection('governanceAudit').doc(), {
      actorId: actor.uid, targetId: id, action: 'ticket-closed', recordedAt: FieldValue.serverTimestamp(),
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

module.exports = router;
