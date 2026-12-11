const express = require('express');
const { getApp, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { requireWebSession } = require('../middleware/webSession');
const { addNotification } = require('../lib/notifications');

const { lifecycleOf, lifecycleFields, publicationIssues } = require('../lib/eventLifecycle');
const router = express.Router();
const idPattern = /^[\w-]{1,128}$/;

function slugifyCollegeId(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'college';
}

async function requireVerifiedActor(req, res, next) {
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.status(401).json({ message: 'Sign in to continue.' });
  const app = getApps()[0] ?? initializeApp();
  let actor;
  try {
    actor = await getAuth(app).verifyIdToken(bearer[1], true);
  } catch {
    return res.status(401).json({ message: 'Sign in to continue.' });
  }
  if (actor.email_verified !== true) {
    return res.status(403).json({ message: 'Verify your email address first.' });
  }
  req.orin = { actor, db: getFirestore(app) };
  return next();
}

function recordAudit(db, actor, data) {
  const entry = {
    actorId: actor.uid,
    actorEmail: actor.email ?? null,
    ...data,
    recordedAt: FieldValue.serverTimestamp(),
  };
  return Promise.all([
    db.collection('auditLogs').add(entry),
    db.collection('governanceAudit').add(entry),
  ]);
}

function txAudit(tx, db, actor, data) {
  const entry = {
    actorId: actor.uid,
    actorEmail: actor.email ?? null,
    ...data,
    recordedAt: FieldValue.serverTimestamp(),
  };
  tx.create(db.collection('auditLogs').doc(), entry);
  tx.create(db.collection('governanceAudit').doc(), entry);
}

// Public-behind-login: Student requests to represent their college (College Admin)
router.post('/college-admin/apply', requireVerifiedActor, async (req, res) => {
  const { actor, db } = req.orin;
  const collegeName = typeof req.body?.collegeName === 'string' ? req.body.collegeName.trim() : '';
  const designation = typeof req.body?.designation === 'string' ? req.body.designation.trim().slice(0, 120) : '';
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
  if (!collegeName || collegeName.length > 200) {
    return res.status(400).json({ message: 'Enter your college or institution name.' });
  }
  if (['admin', 'institution'].includes(actor.role)) {
    return res.status(409).json({ message: 'Your account already has elevated administrative access.' });
  }
  const collegeId = slugifyCollegeId(collegeName);
  const reqRef = db.collection('collegeAdminRequests').doc(actor.uid);
  const existing = await reqRef.get();
  if (existing.exists && existing.get('status') === 'Pending') {
    return res.status(200).json({ status: 'Pending', collegeName: existing.get('collegeName') });
  }
  await reqRef.set({
    uid: actor.uid,
    email: actor.email ?? '',
    name: actor.name ?? '',
    collegeName,
    collegeId,
    designation,
    note,
    status: 'Pending',
    requestedAt: FieldValue.serverTimestamp(),
  });
  return res.status(202).json({ status: 'Pending', collegeId, collegeName });
});

// Any verified user can flag an event for Super Admin moderation
router.post('/events/:eventId/flag', requireVerifiedActor, async (req, res) => {
  const { actor, db } = req.orin;
  const { eventId } = req.params;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  if (!idPattern.test(eventId) || !reason) {
    return res.status(400).json({ message: 'Provide a reason for flagging this event.' });
  }
  const eventDoc = await db.collection('events').doc(eventId).get();
  if (!eventDoc.exists) return res.status(404).json({ message: 'Event not found.' });
  await db.collection('eventFlags').add({
    eventId,
    eventTitle: eventDoc.get('title') ?? 'Untitled Event',
    institutionScope: eventDoc.get('institutionScope') ?? eventDoc.get('hostingCollege') ?? null,
    reason,
    reporterId: actor.uid,
    reporterEmail: actor.email ?? null,
    status: 'Open',
    createdAt: FieldValue.serverTimestamp(),
  });
  return res.status(202).json({ status: 'Open' });
});

const isSuperAdminRole = (role) => role === 'admin' || role === 'super_admin';

// Governance middleware for College Admin (institution) & Super Admin (admin / super_admin)
router.use(requireWebSession, (req, res, next) => {
  const { actor } = req.orin;
  if (isSuperAdminRole(actor.role)) {
    actor.role = 'admin';
  }
  if (actor.role !== 'admin' && !(actor.role === 'institution' && typeof actor.verifiedInstitution === 'string')) {
    return res.status(403).json({ message: 'Governance access required.' });
  }
  return next();
});

router.post('/overview', async (req, res) => {
  const { db, actor } = req.orin;
  const administrator = actor.role === 'admin';
  const auth = getAuth(getApp());
  const eventSource = administrator
    ? db.collection('events')
    : db.collection('events').where('institutionScope', '==', actor.verifiedInstitution);

  const [
    applications,
    events,
    tickets,
    accounts,
    auditPrimary,
    auditLegacy,
    privacy,
    collegeRequestsSnap,
    collegesSnap,
    flagsSnap,
  ] = await Promise.all([
    db.collection('users').where('organizerInterest', '==', true).limit(100).get(),
    eventSource.limit(200).get(),
    administrator ? db.collection('tickets').limit(100).get() : null,
    administrator ? auth.listUsers(200) : auth.listUsers(200).catch(() => ({ users: [] })),
    db.collection('auditLogs').orderBy('recordedAt', 'desc').limit(100).get().catch(() => ({ docs: [] })),
    administrator ? db.collection('governanceAudit').orderBy('recordedAt', 'desc').limit(100).get().catch(() => ({ docs: [] })) : Promise.resolve({ docs: [] }),
    administrator ? db.collection('privacyRequests').limit(100).get() : null,
    administrator ? db.collection('collegeAdminRequests').limit(100).get() : Promise.resolve(null),
    administrator ? db.collection('colleges').limit(100).get() : Promise.resolve(null),
    administrator ? db.collection('eventFlags').limit(100).get() : Promise.resolve(null),
  ]);

  const candidates = applications.empty
    ? { users: [] }
    : await auth.getUsers(applications.docs.map(doc => ({ uid: doc.id })));

  const applicantProfileMap = new Map(applications.docs.map(d => [d.id, d.data()]));

  const allAuthUsers = accounts?.users ?? [];
  const organizers = allAuthUsers
    .filter(user =>
      user.customClaims?.role === 'organizer' &&
      (administrator || user.customClaims?.verifiedInstitution === actor.verifiedInstitution)
    )
    .map(user => ({
      id: user.uid,
      name: user.displayName ?? '',
      email: user.email,
      institution: user.customClaims?.verifiedInstitution ?? null,
      disabled: user.disabled,
    }));

  const eventItems = events.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id,
      title: data.title,
      status: data.status,
      lifecycleStatus: lifecycleOf(data),
      registeredCount: data.registeredCount ?? 0,
      maxCapacity: data.maxCapacity ?? 0,
      institutionScope: data.institutionScope ?? null,
      hostingCollege: data.hostingCollege ?? null,
      organizerId: data.organizerId ?? null,
      organizerName: data.organizerName ?? null,
      currentRoundIndex: data.currentRoundIndex ?? 0,
      rounds: data.rounds ?? [],
      moderationStatus: data.moderationStatus ?? null,
      mode: data.mode ?? null,
      date: data.date ?? null,
    };
  });

  // Merge audit entries (deduplicate if written to both collections)
  const auditSeen = new Set();
  const combinedAudit = [...auditPrimary.docs, ...auditLegacy.docs]
    .map(doc => ({
      id: doc.id,
      action: doc.get('action'),
      targetId: doc.get('targetId'),
      actorId: doc.get('actorId'),
      actorEmail: doc.get('actorEmail') ?? null,
      institution: doc.get('institution') ?? null,
      note: doc.get('note') ?? null,
      recordedAt: doc.get('recordedAt')?.toDate().toISOString() ?? null,
    }))
    .filter(item => {
      if (!administrator && item.institution && item.institution !== actor.verifiedInstitution) return false;
      const key = `${item.action}|${item.targetId}|${item.recordedAt}`;
      if (auditSeen.has(key)) return false;
      auditSeen.add(key);
      return true;
    })
    .sort((a, b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''))
    .slice(0, 80);

  const totalRegistrations = eventItems.reduce((sum, ev) => sum + (ev.registeredCount || 0), 0);

  const colleges = collegesSnap
    ? collegesSnap.docs.map(doc => {
        const d = doc.data();
        const orgCount = organizers.filter(o => o.institution === d.name).length;
        const evCount = eventItems.filter(e => e.institutionScope === d.name || e.hostingCollege === d.name).length;
        return {
          id: doc.id,
          name: d.name,
          adminUid: d.adminUid ?? null,
          adminEmail: d.adminEmail ?? null,
          status: d.status ?? 'Active',
          organizerCount: orgCount,
          eventCount: evCount,
          createdAt: d.createdAt?.toDate?.().toISOString?.() ?? null,
        };
      })
    : [];

  return res.json({
    institution: administrator ? null : actor.verifiedInstitution,
    collegeId: administrator ? null : (actor.collegeId ?? slugifyCollegeId(actor.verifiedInstitution)),
    stats: {
      totalEvents: eventItems.length,
      totalRegistrations,
      activeOrganizers: organizers.length,
      verifiedColleges: colleges.filter(c => c.status !== 'Suspended').length,
    },
    applicants: candidates.users
      .filter(user =>
        user.emailVerified && !user.disabled && !['admin', 'institution', 'organizer'].includes(user.customClaims?.role)
        && (administrator || user.customClaims?.verifiedInstitution === actor.verifiedInstitution || applicantProfileMap.get(user.uid)?.institution === actor.verifiedInstitution)
      )
      .map(user => ({
        id: user.uid,
        name: user.displayName || applicantProfileMap.get(user.uid)?.displayName || '',
        email: user.email,
        institution: user.customClaims?.verifiedInstitution || applicantProfileMap.get(user.uid)?.institution || '',
      })),
    organizers,
    events: eventItems,
    tickets: tickets?.docs.map(doc => ({ id: doc.id, subject: doc.get('subject'), description: doc.get('description'), status: doc.get('status') })) ?? [],
    accounts: administrator
      ? allAuthUsers.map(user => ({
          id: user.uid, email: user.email, role: user.customClaims?.role ?? 'participant',
          institution: user.customClaims?.verifiedInstitution ?? null,
          disabled: user.disabled, canSuspend: user.uid !== actor.uid && !isSuperAdminRole(user.customClaims?.role),
        }))
      : [],
    privacyRequests: privacy?.docs.map(doc => ({ id: doc.id, email: doc.get('email'), status: doc.get('status') })) ?? [],
    collegeAdminRequests: collegeRequestsSnap
      ? collegeRequestsSnap.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          requestedAt: doc.get('requestedAt')?.toDate?.().toISOString?.() ?? null,
        }))
      : [],
    colleges,
    flaggedEvents: flagsSnap
      ? flagsSnap.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          createdAt: doc.get('createdAt')?.toDate?.().toISOString?.() ?? null,
        }))
      : [],
    audit: combinedAudit,
  });
});

router.post('/organizers/:uid/approve', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(uid)) return res.sendStatus(400);
  const auth = getAuth(getApp());
  const profile = db.collection('users').doc(uid);
  const [account, applicant] = await Promise.all([
    auth.getUsers([{ uid }]).then(result => result.users[0]),
    profile.get(),
  ]);
  const matchesInstitution = actor.role === 'admin'
    || account?.customClaims?.verifiedInstitution === actor.verifiedInstitution
    || applicant.get('institution') === actor.verifiedInstitution;
  if (!account || !account.emailVerified || account.disabled || applicant.get('organizerInterest') !== true || !matchesInstitution) {
    return res.status(404).json({ message: 'Organizer application unavailable.' });
  }
  const claims = account.customClaims ?? {};
  if (claims.role && !['participant', 'organizer'].includes(claims.role)) {
    return res.status(409).json({ message: 'The account has another privileged role.' });
  }
  const nextInstitution = claims.verifiedInstitution || (actor.role === 'institution' ? actor.verifiedInstitution : applicant.get('institution')) || undefined;
  await auth.setCustomUserClaims(uid, {
    ...claims,
    role: 'organizer',
    ...(nextInstitution ? { verifiedInstitution: nextInstitution } : {}),
  });
  await profile.set({ organizerInterest: false, organizerApprovedAt: FieldValue.serverTimestamp() }, { merge: true });
  await recordAudit(db, actor, {
    action: 'organizer-approved',
    targetId: uid,
    institution: nextInstitution ?? null,
    ...(note ? { note } : {}),
  });
  return res.sendStatus(204);
});

router.post('/organizers/:uid/reject', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(uid)) return res.sendStatus(400);
  const auth = getAuth(getApp());
  const profileRef = db.collection('users').doc(uid);
  const [account, applicant] = await Promise.all([
    auth.getUsers([{ uid }]).then(result => result.users[0]),
    profileRef.get(),
  ]);
  const matchesInstitution = actor.role === 'admin'
    || account?.customClaims?.verifiedInstitution === actor.verifiedInstitution
    || applicant.get('institution') === actor.verifiedInstitution;
  if (!account || !applicant.exists || applicant.get('organizerInterest') !== true || !matchesInstitution) {
    return res.status(404).json({ message: 'Organizer application unavailable.' });
  }
  await db.runTransaction(async tx => {
    tx.update(profileRef, {
      organizerInterest: false,
      organizerRejectedAt: FieldValue.serverTimestamp(),
      ...(note ? { organizerRejectedNote: note } : {}),
    });
    txAudit(tx, db, actor, {
      action: 'organizer-rejected',
      targetId: uid,
      institution: actor.verifiedInstitution ?? applicant.get('institution') ?? null,
      ...(note ? { note } : {}),
    });
    addNotification(tx, db, uid, {
      title: 'Organizer request update',
      message: `Your organizer access request was not approved.${note ? ` Note: ${note}` : ''}`,
      type: 'organizer-rejected',
    });
  });
  return res.sendStatus(204);
});

router.post('/organizers/:uid/revoke', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(uid) || uid === actor.uid) return res.sendStatus(400);
  const auth = getAuth(getApp());
  const { users: [account] } = await auth.getUsers([{ uid }]);
  if (!account || account.customClaims?.role !== 'organizer') {
    return res.status(404).json({ message: 'Organizer account not found.' });
  }
  if (actor.role !== 'admin' && account.customClaims?.verifiedInstitution !== actor.verifiedInstitution) {
    return res.status(403).json({ message: 'You can only revoke organizers from your own institution.' });
  }
  const claims = { ...(account.customClaims ?? {}), role: 'participant' };
  await auth.setCustomUserClaims(uid, claims);
  await auth.revokeRefreshTokens(uid);
  await recordAudit(db, actor, {
    action: 'organizer-revoked',
    targetId: uid,
    institution: account.customClaims?.verifiedInstitution ?? actor.verifiedInstitution ?? null,
    ...(note ? { note } : {}),
  });
  return res.sendStatus(204);
});

// Super Admin: approve or reject College Admin requests
router.post('/college-admin/:uid/approve', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { uid } = req.params;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(uid)) return res.sendStatus(400);

  const auth = getAuth(getApp());
  const reqRef = db.collection('collegeAdminRequests').doc(uid);
  const [account, reqDoc] = await Promise.all([
    auth.getUsers([{ uid }]).then(r => r.users[0]),
    reqRef.get(),
  ]);
  if (!account || !reqDoc.exists || reqDoc.get('status') !== 'Pending') {
    return res.status(404).json({ message: 'Pending college admin request not found.' });
  }
  const collegeName = reqDoc.get('collegeName');
  const collegeId = reqDoc.get('collegeId') || slugifyCollegeId(collegeName);
  const claims = account.customClaims ?? {};
  await auth.setCustomUserClaims(uid, {
    ...claims,
    role: 'institution',
    verifiedInstitution: collegeName,
    collegeId,
  });

  await db.runTransaction(async tx => {
    tx.set(db.collection('colleges').doc(collegeId), {
      collegeId,
      name: collegeName,
      adminUid: uid,
      adminEmail: account.email ?? '',
      status: 'Active',
      createdAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    tx.update(reqRef, {
      status: 'Approved',
      reviewedBy: actor.uid,
      reviewedAt: FieldValue.serverTimestamp(),
      ...(note ? { note } : {}),
    });
    txAudit(tx, db, actor, {
      action: 'college-admin-approved',
      targetId: uid,
      institution: collegeName,
      ...(note ? { note } : {}),
    });
    addNotification(tx, db, uid, {
      title: 'College Admin approved',
      message: `You are now verified as College Admin for ${collegeName}. Sign out and back in to open your console.`,
      type: 'college-admin-approved',
    });
  });
  return res.sendStatus(204);
});

router.post('/college-admin/:uid/reject', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { uid } = req.params;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(uid)) return res.sendStatus(400);

  const reqRef = db.collection('collegeAdminRequests').doc(uid);
  const reqDoc = await reqRef.get();
  if (!reqDoc.exists || reqDoc.get('status') !== 'Pending') {
    return res.status(404).json({ message: 'Pending college admin request not found.' });
  }
  await db.runTransaction(async tx => {
    tx.update(reqRef, {
      status: 'Rejected',
      reviewedBy: actor.uid,
      reviewedAt: FieldValue.serverTimestamp(),
      ...(note ? { reviewNote: note } : {}),
    });
    txAudit(tx, db, actor, {
      action: 'college-admin-rejected',
      targetId: uid,
      institution: reqDoc.get('collegeName') ?? null,
      ...(note ? { note } : {}),
    });
    addNotification(tx, db, uid, {
      title: 'College Admin request update',
      message: `Your request to represent ${reqDoc.get('collegeName')} was declined.${note ? ` Note: ${note}` : ''}`,
      type: 'college-admin-rejected',
    });
  });
  return res.sendStatus(204);
});

// Super Admin: suspend or restore a verified college
router.post('/colleges/:collegeId/suspension', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { collegeId } = req.params;
  const suspended = req.body?.suspended;
  if (!idPattern.test(collegeId) || typeof suspended !== 'boolean') return res.sendStatus(400);

  const collegeRef = db.collection('colleges').doc(collegeId);
  const outcome = await db.runTransaction(async tx => {
    const snap = await tx.get(collegeRef);
    if (!snap.exists) return 404;
    const nextStatus = suspended ? 'Suspended' : 'Active';
    tx.update(collegeRef, { status: nextStatus, updatedAt: FieldValue.serverTimestamp() });
    txAudit(tx, db, actor, {
      action: suspended ? 'college-suspended' : 'college-restored',
      targetId: collegeId,
      institution: snap.get('name') ?? null,
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

router.post('/events/:eventId/approve', async (req, res) => {
  const { db, actor } = req.orin;
  const { eventId } = req.params;
  if (!idPattern.test(eventId)) return res.sendStatus(400);
  const ref = db.collection('events').doc(eventId);
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists || (actor.role !== 'admin' && snapshot.get('institutionScope') !== actor.verifiedInstitution)) {
      return { status: 404 };
    }
    const event = snapshot.data();
    if (event.moderationStatus === 'Paused') return { status: 409 };
    if (lifecycleOf(event) === 'published') return { status: 204 };
    if (lifecycleOf(event) !== 'pending_approval') return { status: 409 };
    const issues = publicationIssues(event, Date.now());
    if (issues.length) return { status: 422, message: issues.join(' ') };
    tx.update(ref, {
      ...lifecycleFields('published'),
      publishedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    txAudit(tx, db, actor, { action: 'event-approved', targetId: eventId, institution: event.institutionScope ?? null });
    return { status: 204 };
  });
  return result.message ? res.status(result.status).json({ message: result.message }) : res.sendStatus(result.status);
});

// Super Admin: resolve flagged events (dismiss or unpublish/pause)
router.post('/flags/:flagId/resolve', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { flagId } = req.params;
  const action = req.body?.action;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  if (!idPattern.test(flagId) || !['dismiss', 'unpublish'].includes(action)) return res.sendStatus(400);

  const flagRef = db.collection('eventFlags').doc(flagId);
  const outcome = await db.runTransaction(async tx => {
    const flagSnap = await tx.get(flagRef);
    if (!flagSnap.exists) return 404;
    const eventId = flagSnap.get('eventId');
    const eventRef = db.collection('events').doc(eventId);
    const eventSnap = await tx.get(eventRef);

    if (action === 'unpublish' && eventSnap.exists) {
      tx.update(eventRef, { status: 'Paused', moderationStatus: 'Paused', updatedAt: FieldValue.serverTimestamp() });
    }
    tx.update(flagRef, {
      status: action === 'dismiss' ? 'Dismissed' : 'Resolved',
      resolutionAction: action,
      resolvedBy: actor.uid,
      resolvedAt: FieldValue.serverTimestamp(),
      ...(note ? { resolutionNote: note } : {}),
    });
    txAudit(tx, db, actor, {
      action: action === 'dismiss' ? 'flag-dismissed' : 'flag-unpublished-event',
      targetId: eventId,
      institution: flagSnap.get('institutionScope') ?? null,
      ...(note ? { note } : {}),
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

router.post('/accounts/:uid/suspension', async (req, res) => {
  const { db, actor } = req.orin;
  const { uid } = req.params;
  if (actor.role !== 'admin' || uid === actor.uid) return res.sendStatus(403);
  if (!idPattern.test(uid) || typeof req.body?.disabled !== 'boolean') return res.sendStatus(400);
  const auth = getAuth(getApp());
  const { users: [account] } = await auth.getUsers([{ uid }]);
  if (!account) return res.sendStatus(404);
  if (isSuperAdminRole(account.customClaims?.role)) return res.sendStatus(403);
  const disabled = req.body.disabled;
  await auth.updateUser(uid, { disabled });
  if (disabled) await auth.revokeRefreshTokens(uid);
  await recordAudit(db, actor, { action: disabled ? 'account-suspended' : 'account-restored', targetId: uid });
  return res.sendStatus(204);
});

router.post('/events/:id/pause', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!idPattern.test(id)) return res.sendStatus(400);
  const event = db.collection('events').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(event);
    if (!snapshot.exists) return 404;
    if (snapshot.get('moderationStatus') === 'Paused') return 204;
    if (!['Active', 'Published', 'In Progress'].includes(snapshot.get('status'))) return 409;
    tx.update(event, { status: 'Paused', moderationStatus: 'Paused' });
    txAudit(tx, db, actor, {
      targetId: id,
      action: 'event-paused',
      institution: snapshot.get('institutionScope') ?? null,
    });
    return 204;
  });
  return res.sendStatus(outcome);
});

router.post('/tickets/:id/close', async (req, res) => {
  const { db, actor } = req.orin;
  if (actor.role !== 'admin') return res.sendStatus(403);
  const { id } = req.params;
  if (!idPattern.test(id)) return res.sendStatus(400);
  const ticket = db.collection('tickets').doc(id);
  const outcome = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ticket);
    if (!snapshot.exists) return 404;
    if (snapshot.get('status') === 'Closed') return 204;
    tx.update(ticket, { status: 'Closed', closedAt: FieldValue.serverTimestamp() });
    txAudit(tx, db, actor, { targetId: id, action: 'ticket-closed' });
    return 204;
  });
  return res.sendStatus(outcome);
});

module.exports = router;
