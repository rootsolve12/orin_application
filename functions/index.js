// Orin Cloud Functions — notification triggers, audited privileged actions, QR check-in.
const admin = require('firebase-admin');
const { onDocumentUpdated, onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');

admin.initializeApp();
const db = admin.firestore();

/** Write an in-app notification and push it to every registered device. */
async function notify(uid, { type, title, message, eventId }) {
  await db.collection('users').doc(uid).collection('notifications').add({
    type, title, message, eventId: eventId || null, read: false, createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  const snap = await db.collection('users').doc(uid).get();
  const tokens = (snap.data() || {}).fcmTokens || [];
  if (!tokens.length) return;
  const res = await admin.messaging().sendEachForMulticast({ tokens, notification: { title, body: message }, data: { type, eventId: eventId || '' } });
  const dead = tokens.filter((_, i) => !res.responses[i].success && /registration-token-not-registered|invalid-registration-token/.test(res.responses[i].error?.code || ''));
  if (dead.length) await snap.ref.update({ fcmTokens: admin.firestore.FieldValue.arrayRemove(...dead) });
}

const audit = (actorId, action, targetType, targetId, meta = {}) =>
  db.collection('auditLogs').add({ actorId, action, targetType, targetId, meta, createdAt: admin.firestore.FieldValue.serverTimestamp() });

async function eventParticipants(eventId) {
  const regs = await db.collection('events').doc(eventId).collection('registrations').get();
  return regs.docs.filter((d) => String(d.data().status).toLowerCase() === 'approved').map((d) => d.id);
}

/* ───────── Notification triggers ───────── */
exports.onRegistrationStatus = onDocumentUpdated('events/{eventId}/registrations/{uid}', async (e) => {
  const before = e.data.before.data().status; const after = e.data.after.data().status;
  if (before === after || !['Approved', 'Rejected', 'Waitlisted'].includes(after)) return;
  const ev = (await db.collection('events').doc(e.params.eventId).get()).data() || {};
  await notify(e.params.uid, { type: `registration_${after.toLowerCase()}`, title: `Registration ${after.toLowerCase()}`, message: `Your registration for ${ev.title} was ${after.toLowerCase()}.`, eventId: e.params.eventId });
});

exports.onResultsPublished = onDocumentUpdated('events/{eventId}', async (e) => {
  const b = e.data.before.data(); const a = e.data.after.data();
  if (b.resultsPublished || !a.resultsPublished) return;
  await Promise.all((await eventParticipants(e.params.eventId)).map((uid) => notify(uid, { type: 'results_published', title: 'Results are out', message: `Results for ${a.title} have been published.`, eventId: e.params.eventId })));
});

exports.onCertificateIssued = onDocumentCreated('certificates/{id}', async (e) => {
  const c = e.data.data();
  if (c.userId) await notify(c.userId, { type: 'certificate_issued', title: 'Certificate issued', message: `Your certificate for ${c.eventTitle} is ready.`, eventId: c.eventId });
});

/** Every 15 min: announce rounds that just opened and deadlines inside the next 24h. */
exports.roundReminders = onSchedule('every 15 minutes', async () => {
  const now = Date.now();
  const rounds = await db.collectionGroup('rounds').get();
  for (const r of rounds.docs) {
    const d = r.data(); const eventRef = r.ref.parent.parent;
    const opens = d.startDate && new Date(d.startDate).getTime() <= now && !d.openedNotified;
    const end = d.endDate ? new Date(d.endDate).getTime() : null;
    const soon = end && end > now && end - now <= 864e5 && !d.reminderNotified;
    if (!opens && !soon) continue;
    const ev = (await eventRef.get()).data() || {};
    const uids = await eventParticipants(eventRef.id);
    if (opens) await Promise.all(uids.map((u) => notify(u, { type: 'round_opened', title: 'Round opened', message: `${d.name} is now open for ${ev.title}.`, eventId: eventRef.id })));
    if (soon) await Promise.all(uids.map((u) => notify(u, { type: 'deadline_24h', title: 'Deadline in 24 hours', message: `${d.name} for ${ev.title} closes within 24 hours.`, eventId: eventRef.id })));
    await r.ref.update({ ...(opens && { openedNotified: true }), ...(soon && { reminderNotified: true }) });
  }
});

/* ───────── Audited privileged actions ───────── */
const need = (cond, msg = 'Not allowed') => { if (!cond) throw new HttpsError('permission-denied', msg); };
const claims = (req) => { need(req.auth, 'Sign in first'); return req.auth.token; };

exports.resolveOrganizerRequest = onCall(async (req) => {
  const t = claims(req); const { requestId, approve } = req.data;
  const ref = db.collection('organizerRequests').doc(requestId); const r = (await ref.get()).data();
  need(r, 'Request not found');
  const isCollegeReq = r.type === 'college_admin';
  need(t.role === 'super_admin' || (!isCollegeReq && t.role === 'college_admin' && t.collegeId === r.collegeId));
  await ref.update({ status: approve ? 'approved' : 'rejected', resolvedBy: req.auth.uid, resolvedAt: admin.firestore.FieldValue.serverTimestamp() });
  if (approve) {
    const role = isCollegeReq ? 'college_admin' : 'organizer';
    await admin.auth().setCustomUserClaims(r.userId, { role, collegeId: r.collegeId });
    await db.collection('users').doc(r.userId).update({ role, collegeId: r.collegeId });
  }
  await audit(req.auth.uid, `organizer_request.${approve ? 'approved' : 'rejected'}`, 'organizerRequest', requestId);
  return { ok: true };
});

exports.revokeOrganizer = onCall(async (req) => {
  const t = claims(req); const { userId } = req.data;
  const u = (await db.collection('users').doc(userId).get()).data(); need(u);
  need(t.role === 'super_admin' || (t.role === 'college_admin' && t.collegeId === u.collegeId));
  await admin.auth().setCustomUserClaims(userId, { role: 'participant', collegeId: u.collegeId });
  await db.collection('users').doc(userId).update({ role: 'participant' });
  await audit(req.auth.uid, 'organizer.revoked', 'user', userId);
  return { ok: true };
});

exports.suspendCollege = onCall(async (req) => {
  need(claims(req).role === 'super_admin'); const { collegeId, suspended } = req.data;
  await db.collection('colleges').doc(collegeId).update({ suspended: !!suspended });
  await audit(req.auth.uid, suspended ? 'college.suspended' : 'college.unsuspended', 'college', collegeId);
  return { ok: true };
});

/** QR check-in: verifies the scanner organizes the event and the registration is approved. */
exports.checkInByQr = onCall(async (req) => {
  claims(req); const [prefix, kind, eventId, uid] = String(req.data.code || '').split(':');
  if (prefix !== 'orin' || kind !== 'checkin') throw new HttpsError('invalid-argument', 'Not an Orin pass');
  const ev = (await db.collection('events').doc(eventId).get()).data(); need(ev, 'Event not found');
  need(ev.organizerId === req.auth.uid || req.auth.token.role === 'super_admin', 'Only the organizer can check in');
  const ref = db.collection('events').doc(eventId).collection('registrations').doc(uid); const reg = (await ref.get()).data();
  if (!reg || String(reg.status).toLowerCase() !== 'approved') throw new HttpsError('failed-precondition', 'Registration not approved');
  if (reg.checkedIn) throw new HttpsError('already-exists', 'Already checked in');
  await ref.update({ checkedIn: true, checkedInAt: admin.firestore.FieldValue.serverTimestamp() });
  return { ok: true, userId: uid };
});
