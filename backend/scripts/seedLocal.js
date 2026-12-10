const { createHash } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore, Timestamp } = require('firebase-admin/firestore');
const { useLocalFirebase } = require('../lib/localFirebase');

if (!useLocalFirebase()) throw new Error('Demo fixtures require ORIN_LOCAL_EMULATORS=true and loopback Firebase emulators for demo-orin.');

const firebase = initializeApp({ projectId: 'demo-orin' });
const auth = getAuth(firebase);
const db = getFirestore(firebase);
const college = 'Demo College of Technology';
const password = 'OrinDemo!2026';
const accounts = [
  ['student', 'participant', 'Sam Student'],
  ['organizer', 'organizer', 'Olivia Organizer'],
  ['evaluator', 'participant', 'Evan Evaluator'],
  ['college', 'institution', 'Casey College Admin'],
  ['admin', 'admin', 'Ari Super Admin'],
];

async function seed() {
  for (const [id, role, displayName] of accounts) {
    const uid = `demo-${id}`;
    const email = `${id}@orin.example`;
    const account = { displayName, email, password, emailVerified: true };
    try { await auth.updateUser(uid, account); }
    catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
      await auth.createUser({ uid, ...account });
    }
    await auth.setCustomUserClaims(uid, { role, verifiedInstitution: college });
    await db.collection('users').doc(uid).set({ uid, displayName, email, institution: college,
      role: 'participant', onboardingComplete: true, skills: ['Research', 'Design'], interests: ['Innovation'] }, { merge: true });
  }
  const collegeId = createHash('sha256').update(college.normalize('NFKC').toLowerCase()).digest('hex').slice(0, 32);
  await db.collection('colleges').doc(collegeId).set({ name: college, adminUid: 'demo-college', status: 'Verified' }, { merge: true });
  const event = db.collection('events').doc('demo-innovation');
  if (!(await event.get()).exists) {
    const now = Date.now();
    const day = 86_400_000;
    const prototype = 'prototype-review';
    const final = 'final-presentation';
    const batch = db.batch();
    batch.create(event, {
      organizerId: 'demo-organizer', organizerName: 'Olivia Organizer', title: 'Campus Innovation Showcase',
      description: 'Design a practical solution for your campus. Start with a prototype, then present a refined project.',
      status: 'Active', category: 'Innovation Challenges', difficulty: 'Beginner', mode: 'Online',
      institutionScope: college, hostingCollege: college, eligibility: 'Open to All', tags: 'Research, Design, Innovation',
      date: Timestamp.fromMillis(now - day), endDate: Timestamp.fromMillis(now + 4 * day),
      registrationDeadline: Timestamp.fromMillis(now + day), maxCapacity: 50, registeredCount: 2,
      rounds: ['Prototype review', 'Final presentation'], roundSchemaVersion: 1, currentRoundIndex: 0,
      createdAt: FieldValue.serverTimestamp(), publishedAt: FieldValue.serverTimestamp(),
    });
    batch.create(event.collection('rounds').doc(prototype), { name: 'Prototype review', type: 'Submission', position: 0,
      startsAt: new Date(now - day).toISOString(), endsAt: new Date(now + 2 * day).toISOString(),
      instructions: 'Share a **working prototype** and a short explanation of the problem.', cutoffCount: 10, actionUrl: '' });
    batch.create(event.collection('rounds').doc(final), { name: 'Final presentation', type: 'Submission', position: 1,
      startsAt: new Date(now + 2 * day).toISOString(), endsAt: new Date(now + 4 * day).toISOString(),
      instructions: 'Submit the **final project** and describe what changed after review.', cutoffCount: '', actionUrl: '' });
    batch.create(event.collection('registrations').doc('demo-student'), { eventId: event.id, userId: 'demo-student',
      status: 'Approved', seatReserved: true, registeredAt: FieldValue.serverTimestamp() });
    batch.update(db.collection('users').doc('demo-student'), { registeredEvents: FieldValue.arrayUnion(event.id) });
    // A separate test participant gives the evaluator a real assignment without locking the demo student's draft.
    batch.create(event.collection('registrations').doc('fixture-entrant'), { eventId: event.id, userId: 'fixture-entrant',
      status: 'Approved', seatReserved: true, registeredAt: FieldValue.serverTimestamp(), autoFilledProfile: { name: 'Demo Participant' } });
    const projectId = `fixture-entrant~${prototype}`;
    batch.create(event.collection('submissions').doc(projectId), { eventId: event.id, userId: 'fixture-entrant',
      roundId: prototype, roundName: 'Prototype review', status: 'Submitted', isFinalLock: true,
      links: [{ type: 'Sample project', url: 'https://example.org/' }], files: [], submittedAt: FieldValue.serverTimestamp() });
    batch.create(db.collection('evaluationAssignments').doc(`${event.id}~${projectId}`), { eventId: event.id,
      submissionUid: projectId, evaluatorId: 'demo-evaluator', organizerId: 'demo-organizer', status: 'Assigned' });
    await batch.commit();
  }
  console.log('Local ORIN accounts: student, organizer, evaluator, college and admin @orin.example');
}

seed().catch(error => { console.error(error); process.exitCode = 1; });
